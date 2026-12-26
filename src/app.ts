import app from "../app.json" with { type: "json" };
import { makePdf } from "./pdf/makePdf";
import { fileNameFor } from "./lib/fileName";
import { chooseFile, download, mayWrite, readFrom, readIfChanged, type ReadFile } from "./store/files";
import { Keeper, setAside, titleOf, type SaveState } from "./store/keeper";
import { library, newScript, type SavedScript } from "./store/library";
import { claim } from "./store/windows";
import { ask } from "./ui/dialog";
import { h } from "./ui/dom";
import { createHome, nameOf } from "./ui/home";
import { createStatus } from "./ui/status";
import { createStudio } from "./ui/studio";

const root = document.querySelector<HTMLElement>("#app")!;

interface OpenScript {
  id: string;
  close(): Promise<void>;
}
let current: OpenScript | undefined;
/** Scripts still finishing their last save, by id, so that reopening one waits for it. */
const closing = new Map<string, Promise<void>>();
/** Counts screens, so one that was slow to load can't replace a newer one. */
let turn = 0;

const HOME = "";
const scriptHash = (id: string) => `#script/${id}`;

function goTo(hash: string) {
  if (location.hash === hash || (!hash && !location.hash)) void showScreen();
  else if (hash) location.hash = hash;
  else {
    history.pushState(null, "", location.pathname + location.search);
    void showScreen();
  }
}

async function showScreen() {
  const mine = ++turn;
  document.querySelectorAll("dialog").forEach((dialog) => dialog.close());
  if (current) {
    const { id, close } = current;
    current = undefined;
    const done = close().finally(() => closing.delete(id));
    closing.set(id, done);
  }
  const id = /^#script\/(.+)$/.exec(location.hash)?.[1];
  if (id) await showScript(id, mine);
  else await showHome(mine);
}

// Home

async function showHome(mine: number, message?: string) {
  await Promise.all(closing.values());
  let scripts: SavedScript[] = [];
  try {
    scripts = await library.all();
  } catch (error) {
    console.error("Could not read the scripts on this computer", error);
    message ??= "We can’t reach the scripts on this computer. You can still open one from a file.";
  }
  if (mine !== turn) return;
  // One she started and never wrote in isn't worth a place in the list.
  const isBlank = (script: SavedScript) => !script.text.trim() && !script.file;
  const shown = scripts.filter((script) => !isBlank(script)).sort((a, b) => b.changedAt - a.changedAt);
  document.title = app.name;
  root.replaceChildren(
    createHome(
      shown,
      {
        write: () => void startNew(),
        open: () => void openFile(),
        resume: (script) => void resume(script),
        remove: (script) => void remove(script),
      },
      message,
    ),
  );
}

async function startNew() {
  const script = newScript();
  // If this fails she can still write: the status says it isn't being kept, and offers a file.
  await library.put(script).catch(() => unkept.set(script.id, script));
  goTo(scriptHash(script.id));
}
/** Scripts this computer wouldn't store, so they can at least be opened and saved as files. */
const unkept = new Map<string, SavedScript>();

async function openFile() {
  let read: ReadFile | undefined;
  try {
    read = await chooseFile();
  } catch (error) {
    console.error("Could not open the file", error);
    await showHome(++turn, "We couldn’t open that file. It hasn’t been changed.");
    return;
  }
  if (read) await openRead(read);
}

/** Opens what was read from a file, going back to the script here if it's one she has had open. */
async function openRead(read: ReadFile) {
  const { handle } = read.file;
  // Asked now, while Chrome can still see that she chose this file, so changes save by themselves.
  if (handle) await mayWrite(handle, true).catch(() => false);
  await Promise.all(closing.values());
  const known = await findSame(read);
  if (known) {
    if (handle) await catchUp(known, read);
    await library.put(known);
    goTo(scriptHash(known.id));
    return;
  }
  const script = newScript({ text: read.text, style: read.style, file: read.file });
  await library.put(script).catch(() => unkept.set(script.id, script));
  goTo(scriptHash(script.id));
}

async function findSame({ file, text }: ReadFile): Promise<SavedScript | undefined> {
  const scripts = await library.all().catch(() => []);
  for (const script of scripts) {
    if (!script.file) continue;
    if (file.handle && script.file.handle) {
      if (await script.file.handle.isSameEntry(file.handle)) return script;
    } else if (!file.handle && script.file.name === file.name && script.text === text) return script;
  }
  return undefined;
}

/** Settles a script with what its file holds now, asking if both have changed. */
async function catchUp(script: SavedScript, read: ReadFile): Promise<void> {
  const fileChanged = read.text !== script.file?.text;
  const changedHere = script.text !== script.file?.text;
  if (!fileChanged || read.text === script.text) {
    script.file = read.file;
    return;
  }
  if (!changedHere) {
    Object.assign(script, { text: read.text, style: read.style, file: read.file, cursor: 0, changedAt: Date.now() });
    return;
  }
  const keep = await askWhichVersion(script.file?.name ?? read.file.name);
  if (keep) await setAside(script, keep, read);
}

function askWhichVersion(name: string) {
  return ask<"here" | "file">(
    "Two versions",
    [
      `“${name}” was changed somewhere else, and you have changed the script here too.`,
      "Which one do you want to carry on with? The other one is kept in your scripts, so nothing is lost.",
    ],
    [
      { label: "The one here", value: "here" },
      { label: "The one in the file", value: "file" },
    ],
  );
}

/** Opens a script from the list, checking its file while there is a click to ask Chrome with. */
async function resume(script: SavedScript) {
  const file = script.file;
  if (file?.handle) {
    try {
      if (await mayWrite(file.handle, true)) {
        const read = await readIfChanged(file);
        if (read) {
          await catchUp(script, read);
          await library.put(script);
        }
      }
    } catch (error) {
      // The file is out of reach. The script here is still the one she knows, so open that.
      console.error("Could not check the file", error);
    }
  }
  goTo(scriptHash(script.id));
}

async function remove(script: SavedScript) {
  const name = nameOf(script);
  const isSure = await ask<boolean>(`Remove ${name}?`, await whatRemovingMeans(script), [
    { label: "Keep it", value: false },
    { label: "Remove it", value: true },
  ]);
  if (!isSure) return;
  await library.remove(script.id);
  await showHome(++turn);
}

/** Whether her words are anywhere else, as far as can be told without asking for permission. */
async function whatRemovingMeans({ file, text }: SavedScript): Promise<string[]> {
  if (!file) return ["It’s only on this computer. Removing it deletes it for good."];
  if (!file.handle) {
    return [
      `You have opened or downloaded it as “${file.name}”. If you still have that file, it stays where it is.`,
      ...(file.text === text ? [] : ["The newest changes aren’t in it. They are only here."]),
    ];
  }
  try {
    if ((await file.handle.queryPermission?.({ mode: "read" })) !== "granted") {
      return [`Your file “${file.name}” stays where you saved it, if you haven’t moved or deleted it.`, ...behind(file.text === text)];
    }
    const now = await readFrom(file.handle);
    return [`Your file “${file.name}” is still where you saved it, and it stays there.`, ...behind(now.text === text)];
  } catch {
    return [`We can’t find your file “${file.name}”, so this may be the only copy. Removing it deletes it for good.`];
  }
}
const behind = (isSame: boolean) => (isSame ? [] : ["The newest changes aren’t in that file. They are only here."]);

// Writing

async function showScript(id: string, mine: number, steal = false) {
  await closing.get(id);
  const script = unkept.get(id) ?? (await library.get(id).catch(() => undefined));
  if (mine !== turn) return;
  if (!script) {
    goTo(HOME);
    return;
  }

  let keeper: Keeper | undefined;
  let clearAway: (() => void) | undefined;
  const letGo = await claim(id, {
    steal,
    onStolen: () => {
      keeper?.stop();
      clearAway?.();
      current = undefined;
      void ask("Open somewhere else", ["This script is now open in another window, so it has closed here."], [
        { label: "OK", value: true },
      ]).then(() => goTo(HOME));
    },
  });
  if (mine !== turn) return letGo?.();
  if (!letGo) {
    root.replaceChildren();
    const useHere = await ask("Already open", ["This script is open in another window."], [
      { label: "Use it here instead", value: true, main: true },
      { label: "Go back", value: false },
    ]);
    if (mine !== turn) return;
    if (useHere) await showScript(id, mine, true);
    else goTo(HOME);
    return;
  }

  const status = createStatus((state) => void fix(state));
  const saveButton = h("button", { type: "button", class: "press", on: { click: () => void save() } }, "Save");
  const pdfButton = h("button", { type: "button", class: "press main", on: { click: () => void print() } }, "Make a PDF");
  const bar = [
    h("button", { type: "button", class: "press", on: { click: () => goTo(HOME) } }, "My scripts"),
    status.quiet,
    status.loud,
    saveButton,
    pdfButton,
  ];
  const studio = createStudio({
    text: script.text,
    cursor: script.cursor,
    bar,
    onChange: (text, cursor) => {
      keeper?.change(text, cursor);
      showTitle();
    },
  });
  keeper = new Keeper(script, status.update);
  if (unkept.has(id)) void keeper.now();

  function showTitle() {
    document.title = `${titleOf(script!.text) || "No title yet"} – ${app.name}`;
  }

  async function save() {
    try {
      const downloaded = await keeper!.save();
      if (downloaded) studio.say(`“${downloaded}” is in your downloads.`);
    } catch (error) {
      console.error("Could not save", error);
      studio.say("That didn’t save. Your words are still here. Try again.");
    }
  }

  let isMaking = false;
  async function print() {
    if (isMaking) return;
    const { text } = script!;
    if (!text.trim()) return studio.say("There’s nothing to print yet.");
    isMaking = true;
    pdfButton.textContent = "Making it…";
    try {
      const name = fileNameFor(titleOf(text), "pdf");
      download((await makePdf(text)) as Uint8Array<ArrayBuffer>, "application/pdf", name);
      studio.say(`“${name}” is in your downloads.`, true);
    } catch (error) {
      console.error("Could not make the PDF", error);
      studio.say("The PDF didn’t work. Your words are safe. Try again.");
    } finally {
      isMaking = false;
      pdfButton.textContent = "Make a PDF";
    }
  }

  async function fix(state: SaveState) {
    // The button that was pressed goes once it has worked, so the cursor goes back to the script.
    if (document.activeElement?.closest(".problem")) studio.view.focus();
    if (state !== "file-changed") return save();
    const other = await keeper!.otherVersion().catch(() => undefined);
    // It has gone back to how it was, so an ordinary save will do.
    if (!other) return save();
    const keep = await askWhichVersion(script!.file!.name);
    if (!keep) return;
    await keeper!.settle(keep, other);
    if (keep === "file") void showScreen();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    // Printing the screen would only print the buttons, so Ctrl+P makes the PDF instead.
    const run = { s: save, p: print }[event.key.toLowerCase()];
    if (!run) return;
    event.preventDefault();
    if (!document.querySelector("dialog[open]")) void run();
  };
  document.addEventListener("keydown", onKeyDown);
  clearAway = () => {
    document.removeEventListener("keydown", onKeyDown);
    studio.destroy();
  };

  current = {
    id,
    close: async () => {
      clearAway!();
      await keeper!.close();
      if (!script.text.trim() && !script.file) await library.remove(id).catch(() => {});
      letGo();
    },
  };
  root.replaceChildren(studio.element);
  showTitle();
  // Asks Chrome not to clear this away when the computer runs short of space.
  void navigator.storage?.persist?.();
}

/** Scripts opened from the Files app, once this is installed. */
async function openLaunched(files: readonly FileSystemHandle[]) {
  for (const handle of files) {
    if (handle.kind !== "file") continue;
    try {
      await openRead(await readFrom(handle as FileSystemFileHandle));
    } catch (error) {
      console.error("Could not open the file", error);
      goTo(HOME);
      await showHome(++turn, "We couldn’t open that file. It hasn’t been changed.");
    }
  }
}

export function start() {
  addEventListener("hashchange", () => void showScreen());
  void showScreen();
  window.launchQueue?.setConsumer(({ files }) => void openLaunched(files));
  if (import.meta.env.PROD) {
    // After the first visit everything is on the computer, and it works without wifi.
    navigator.serviceWorker
      ?.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: "none" })
      .catch((error: unknown) => console.warn("This won’t work without wifi yet", error));
  }
}
