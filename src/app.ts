import app from "../app.json" with { type: "json" };
import { makePdf } from "./pdf/makePdf";
import { count } from "./lib/count";
import { fileNameFor } from "./lib/fileName";
import { chooseFile, download, mayWrite, readFrom, readIfChanged, type ReadFile } from "./store/files";
import { fileProblem, Keeper, setAside, titleOf, type FileProblem, type SaveState } from "./store/keeper";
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
  close(handOver: boolean): Promise<boolean>;
  rescue(): Promise<void>;
}
let current: OpenScript | undefined;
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
    const open = current;
    const closed = await open.close(false);
    if (mine !== turn) return;
    if (!closed) {
      history.replaceState(null, "", scriptHash(open.id));
      await open.rescue();
      return;
    }
  }
  const id = /^#script\/(.+)$/.exec(location.hash)?.[1];
  if (id) await showScript(id, mine);
  else await showHome(mine);
}

// Home

async function showHome(mine: number, message?: string) {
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
        resume: (script) => goTo(scriptHash(script.id)),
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
  const known = await findSame(read);
  if (known) {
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
async function catchUp(script: SavedScript, read: ReadFile): Promise<FileProblem | undefined> {
  const fileChanged = read.text !== script.file?.text;
  const changedHere = script.text !== script.file?.text;
  // A save that stopped halfway can leave the file empty. That mustn't empty the script as well:
  // her words stay, and go back into the file.
  const isEmptied = !read.text.trim() && !!script.text.trim();
  if (!fileChanged || read.text === script.text || isEmptied) {
    script.file = read.file;
    return;
  }
  if (!changedHere) {
    Object.assign(script, { text: read.text, style: read.style, file: read.file, cursor: 0, changedAt: Date.now() });
    return;
  }
  const keep = await askWhichVersion(script.file?.name ?? read.file.name);
  if (!keep) return "file-changed";
  try {
    await setAside(script, keep, read);
  } catch (error) {
    // The original is still safe here. Leave the conflict open until both copies can be kept.
    console.error("Could not keep both versions", error);
    return "file-changed";
  }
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

/** A card may have been on screen for hours while another window changed the script. */
async function remove({ id }: SavedScript) {
  const release = await claim(id);
  if (!release) {
    await ask("Already open", ["Close this script in the other window before removing it."], [
      { label: "OK", value: true },
    ]);
    return;
  }
  try {
    const script = await library.get(id);
    if (script) {
      const isSure = await ask<boolean>(`Remove ${nameOf(script)}?`, await whatRemovingMeans(script), [
        { label: "Keep it", value: false },
        { label: "Remove it", value: true },
      ]);
      if (!isSure) return;
      await library.remove(id);
    }
    await showHome(++turn);
  } finally {
    await release();
  }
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

/** Scripts this window is still opening, by id. */
const opening = new Map<string, Promise<void>>();

/**
 * A slow file leaves the home screen up for a moment, and she may press the script again. The
 * second press waits for the first to let go, or it would find the script "open in another window".
 */
async function showScript(id: string, mine: number) {
  const before = opening.get(id);
  const done = (async () => {
    await before?.catch(() => {});
    if (mine === turn) await openScript(id, mine);
  })();
  opening.set(id, done);
  try {
    await done;
  } finally {
    if (opening.get(id) === done) opening.delete(id);
  }
}

async function openScript(id: string, mine: number, transfer = false): Promise<void> {
  const letGo = await claim(id, async () => {
    const ownerTurn = turn;
    const open = current;
    if (!open || open.id !== id || document.querySelector("dialog[open]")) return false;
    if (!(await open.close(true))) return false;
    if (ownerTurn === turn) {
      root.replaceChildren();
      void ask("Open somewhere else", ["This script is now open in another window, so it has closed here."], [
        { label: "OK", value: true },
      ]).then(() => {
        if (ownerTurn === turn) goTo(HOME);
      });
    }
    return true;
  }, transfer);
  if (mine !== turn) return letGo?.();
  if (!letGo) {
    root.replaceChildren();
    if (transfer) {
      await ask("Still open", ["Save and close this script in the other window first."], [
        { label: "OK", value: true },
      ]);
      if (mine === turn) goTo(HOME);
      return;
    }
    const useHere = await ask("Already open", ["This script is open in another window."], [
      { label: "Use it here instead", value: true, main: true },
      { label: "Go back", value: false },
    ]);
    if (mine !== turn) return;
    if (useHere) await openScript(id, mine, true);
    else goTo(HOME);
    return;
  }

  // Both the database and the file can change while we wait for the previous writer.
  // Only reconcile them after taking the lock, including when opening from Files.
  try {
    const script = unkept.get(id) ?? (await library.get(id));
    if (mine !== turn) return;
    if (!script) return goTo(HOME);
    let problem: FileProblem | undefined;
    const file = script.file;
    if (file?.handle && !unkept.has(id)) {
      if (navigator.userActivation?.isActive) await mayWrite(file.handle, true).catch(() => false);
      // A failed read must not look like a successful check of an unchanged file.
      const read = await readIfChanged(file).catch((error: unknown) => {
        problem = fileProblem(error);
        return undefined;
      });
      if (mine !== turn) return;
      if (read) {
        problem = await catchUp(script, read);
        if (mine !== turn) return;
        if (!problem) {
          await library.put(script).catch((error) => {
            // It still opens when the computer is full, and the status says where her words are.
            console.error("Could not keep what the file holds", error);
            if (mine === turn) unkept.set(id, script);
          });
        }
      }
    }
    if (mine !== turn) return;
    startWriting(script, letGo, problem);
  } catch (error) {
    console.error("Could not open this script", error);
    if (mine === turn) {
      history.replaceState(null, "", location.pathname + location.search);
      await showHome(++turn, "We couldn’t open that script. Your other scripts are still here.");
    }
  } finally {
    if (current?.id !== id) await letGo();
  }
}

function startWriting(script: SavedScript, letGo: () => Promise<void>, problem?: FileProblem) {
  const { id } = script;
  let keeper: Keeper | undefined;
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
  let startedWriting = false;
  const studio = createStudio({
    text: script.text,
    cursor: script.cursor,
    bar,
    onChange: (text, cursor, title) => {
      // Cursor moves also come through here. Keeper replaces script.text on an edit.
      const firstEdit = !startedWriting && text !== script.text;
      keeper?.change(text, cursor);
      showTitle(title);
      if (firstEdit) {
        startedWriting = true;
        void count("writing");
      }
    },
  });
  keeper = new Keeper(script, status.update, problem);
  if (unkept.has(id)) void keeper.now();

  function showTitle(title = titleOf(script.text)) {
    const next = `${title || "No title yet"} – ${app.name}`;
    if (document.title !== next) document.title = next;
  }

  async function save(copy = false) {
    try {
      const downloaded = await keeper!.save(copy);
      if (downloaded) studio.say(`“${downloaded}” is in your downloads.`);
    } catch (error) {
      console.error("Could not save", error);
      studio.say("That didn’t save. Your words are still here. Try again.");
    }
  }

  let isMaking = false;
  async function print() {
    if (isMaking) return;
    const { text } = script;
    if (!text.trim()) return studio.say("There’s nothing to print yet.");
    isMaking = true;
    pdfButton.textContent = "Making it…";
    try {
      const name = fileNameFor(titleOf(text), "pdf");
      download((await makePdf(text)) as Uint8Array<ArrayBuffer>, "application/pdf", name);
      void count("pdf");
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
    if (state !== "file-changed") return save(state === "failed");
    const other = await keeper!.otherVersion().catch(() => undefined);
    // It has gone back to how it was, so an ordinary save will do.
    if (!other) return save();
    const keep = await askWhichVersion(script.file!.name);
    if (!keep) return;
    // The page still shows the version she's leaving, so nothing more can be typed into it.
    studio.element.inert = keep === "file";
    try {
      await keeper!.settle(keep, other);
    } catch (error) {
      console.error("Could not keep both versions", error);
      studio.element.inert = false;
      studio.view.focus();
      studio.say("That didn’t save. Your words are still here. Try again.");
      return;
    }
    if (keep === "file") void showScreen();
  }

  const onKeyDown = (event: KeyboardEvent) => {
    if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey) return;
    // Printing the screen would only print the buttons, so Ctrl+P makes the PDF instead.
    const run = { s: save, p: print }[event.key.toLowerCase()];
    if (!run) return;
    event.preventDefault();
    if (!studio.element.inert && !document.querySelector("dialog[open]")) void run();
  };
  document.addEventListener("keydown", onKeyDown);
  let closing: Promise<boolean> | undefined;
  let discard = false;
  async function close(handOver: boolean) {
    // No further typing between the final snapshot and releasing the lock.
    studio.element.inert = true;
    if (discard) keeper!.stop();
    else if (!(await keeper!.close(handOver))) {
      studio.element.inert = false;
      studio.view.focus();
      return false;
    }
    document.removeEventListener("keydown", onKeyDown);
    studio.destroy();
    if (!discard && !handOver && !script.text.trim() && !script.file) await library.remove(id).catch(() => {});
    unkept.delete(id);
    current = undefined;
    await letGo();
    return true;
  }

  current = {
    id,
    close: (handOver) => {
      closing ??= close(handOver).finally(() => { closing = undefined; });
      return closing;
    },
    rescue: async () => {
      const choice = await ask("Your changes aren’t saved", ["Save a copy before leaving this script."], [
        { label: "Keep writing", value: "stay" },
        { label: "Save a copy", value: "copy" },
        { label: "Leave without saving", value: "leave" },
      ]);
      if (choice === "copy") await save(true);
      if (choice === "leave") {
        discard = true;
        return goTo(HOME);
      }
      studio.view.focus();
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
      if (current) await ask("We couldn’t open that file", ["It hasn’t been changed."], [{ label: "OK", value: true }]);
      else await showHome(++turn, "We couldn’t open that file. It hasn’t been changed.");
    }
  }
}

export function start() {
  void count("open");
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
