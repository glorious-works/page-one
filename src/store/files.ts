import { fileNameFor } from "../lib/fileName";
import { decodeFile, encodeFile, type FileStyle } from "../lib/textFile";
import type { ScriptFile } from "./library";

const PICKER: PickerOptions = {
  // Chrome reopens the window in whichever folder was used last under this name.
  id: "scripts",
  types: [{ description: "Script", accept: { "text/plain": [".fountain", ".txt"] } }],
};

export const canKeepFiles = () => typeof window.showSaveFilePicker === "function";

export interface ReadFile {
  file: ScriptFile;
  text: string;
  style: FileStyle;
}

const stampOf = (file: File) => `${file.lastModified} ${file.size}`;

export async function readFrom(handle: FileSystemFileHandle): Promise<ReadFile> {
  const file = await handle.getFile();
  const { text, style } = decodeFile(await file.arrayBuffer());
  return { text, style, file: { name: handle.name, handle, text, stamp: stampOf(file) } };
}

/** Whether the file has something in it that wasn't there when it was last read or written here. */
export async function readIfChanged(file: ScriptFile): Promise<ReadFile | undefined> {
  // After a failed first save there is no baseline. Another writer may have filled the
  // chosen file since then, so check it on every retry, including automatic saves.
  if (file.text === undefined) return readFrom(file.handle!);
  const now = await file.handle!.getFile();
  if (stampOf(now) === file.stamp) return undefined;
  const read = await readFrom(file.handle!);
  return read.text === file.text ? undefined : read;
}

export async function writeTo(handle: FileSystemFileHandle, text: string, style: FileStyle): Promise<ScriptFile> {
  const writable = await handle.createWritable();
  try {
    await writable.write(encodeFile(text, style));
    // Nothing reaches the file until this, so a failure leaves what was there before.
    await writable.close();
  } catch (error) {
    await writable.abort().catch(() => {});
    throw error;
  }
  return { name: handle.name, handle, text, stamp: stampOf(await handle.getFile()) };
}

/** Whether we may write to the file. Only asks her when `ask` is set, which needs a click. */
export async function mayWrite(handle: FileSystemFileHandle, ask: boolean): Promise<boolean> {
  const mode = { mode: "readwrite" } as const;
  if (!handle.queryPermission || !handle.requestPermission) return true;
  if ((await handle.queryPermission(mode)) === "granted") return true;
  return ask && (await handle.requestPermission(mode)) === "granted";
}

/** Runs one of the computer's own file windows. Closing it without choosing isn't an error. */
async function orNothing<T>(choosing: Promise<T>): Promise<T | undefined> {
  try {
    return await choosing;
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") return undefined;
    throw error;
  }
}

export const chooseWhereToSave = (title: string) =>
  orNothing(window.showSaveFilePicker!({ ...PICKER, suggestedName: fileNameFor(title, "fountain") }));

/** Asks for a script to open. */
export async function chooseFile(): Promise<ReadFile | undefined> {
  if (window.showOpenFilePicker) {
    const handles = await orNothing(window.showOpenFilePicker(PICKER));
    return handles?.[0] && readFrom(handles[0]);
  }
  return new Promise((resolve, reject) => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".fountain,.txt,text/plain";
    input.addEventListener("cancel", () => resolve(undefined));
    input.addEventListener("change", () => {
      const chosen = input.files?.[0];
      if (!chosen) return resolve(undefined);
      chosen
        .arrayBuffer()
        .then((bytes) => {
          const { text, style } = decodeFile(bytes);
          resolve({ text, style, file: { name: chosen.name, text } });
        })
        .catch(reject);
    });
    input.click();
  });
}

export function download(content: BlobPart, type: string, name: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  // Long enough for the download to have started.
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
