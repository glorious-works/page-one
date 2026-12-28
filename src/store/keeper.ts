import { parse } from "../fountain/parse";
import { readTitlePage } from "../fountain/front";
import { fileNameFor } from "../lib/fileName";
import { encodeFile } from "../lib/textFile";
import { canKeepFiles, chooseWhereToSave, download, mayWrite, readIfChanged, writeTo, type ReadFile } from "./files";
import { library, newScript, type SavedScript } from "./library";

export type FileProblem =
  /** Chrome needs her to say yes before it can use the file again. */
  | "file-asks"
  | "file-missing"
  | "file-failed"
  /** The file holds something else, so nothing has been replaced. */
  | "file-changed";

export type SaveState =
  | "saving"
  /** On this computer, with no file yet. */
  | "computer"
  /** On this computer and in her file. */
  | "file"
  /** In her file, but this computer won't keep a copy. */
  | "file-only"
  /** On this computer. The file is taking a while. */
  | "file-slow"
  | FileProblem
  /** Not kept anywhere yet. */
  | "failed";

export function fileProblem(error: unknown): FileProblem {
  if (error instanceof DOMException) {
    if (error.name === "NotFoundError") return "file-missing";
    if (error.name === "NotAllowedError") return "file-asks";
  }
  return "file-failed";
}

/** Kept on this computer this soon after a change. The spec allows a second. */
const COMPUTER_DELAY = 300;
/** Files go when she pauses, or this often if she doesn't. */
const FILE_PAUSE = 1000;
const FILE_LONGEST = 8000;
const SLOW = 8000;

export const titleOf = (text: string) => readTitlePage(parse(text)).title.trim();

/**
 * Keeps one open script safe. Every change goes to this computer first; the file, if there is
 * one, follows. It never says something is saved before it is.
 */
export class Keeper {
  private computerTimer?: number;
  private fileTimer?: number;
  private fileDue = 0;
  private writing?: Promise<void>;
  private isStopped = false;
  private unkept = false;
  private localFailed = false;
  /** While the computer's save window is open. */
  private isChoosing = false;
  private isSlow = false;

  constructor(
    readonly script: SavedScript,
    private readonly onState: (state: SaveState) => void,
    private problem?: FileProblem,
  ) {
    this.report();
    if (this.fileIsBehind && !this.problem) void this.toFile(false);
    addEventListener("pagehide", this.now);
    document.addEventListener("visibilitychange", this.now);
  }

  private get fileIsBehind() {
    return !!this.script.file?.handle && this.script.file.text !== this.script.text;
  }

  /** Whether a file has every word, including one she downloaded. */
  private get fileIsCurrent() {
    const { file, text } = this.script;
    return !!file && file.text === text && !this.problem;
  }

  private readonly warnBeforeLeaving = (event: BeforeUnloadEvent) => {
    event.preventDefault();
    event.returnValue = true;
  };

  get state(): SaveState {
    if (this.localFailed) {
      if (this.fileIsCurrent) return "file-only";
      // Her file is about to have it, so there's no alarm to raise unless that fails too.
      return this.fileIsBehind && !this.problem && !this.isSlow ? "saving" : "failed";
    }
    if (this.unkept) return "saving";
    if (this.problem) return this.problem;
    if (!this.script.file?.handle) return "computer";
    if (this.fileIsBehind) return this.isSlow ? "file-slow" : "saving";
    return "file";
  }

  private report() {
    if (this.isStopped) return;
    if (this.localFailed && !this.fileIsCurrent) addEventListener("beforeunload", this.warnBeforeLeaving);
    else removeEventListener("beforeunload", this.warnBeforeLeaving);
    this.onState(this.state);
  }

  change(text: string, cursor: number) {
    if (this.isStopped) return;
    this.script.cursor = cursor;
    if (text !== this.script.text) {
      this.script.text = text;
      this.script.changedAt = Date.now();
      this.unkept = true;
      this.fileDue ||= Date.now() + FILE_LONGEST;
      clearTimeout(this.fileTimer);
      const wait = Math.min(FILE_PAUSE, Math.max(0, this.fileDue - Date.now()));
      this.fileTimer = window.setTimeout(() => void this.toFile(false), wait);
      this.report();
    }
    this.computerTimer ??= window.setTimeout(this.now, COMPUTER_DELAY);
  }

  /** Puts it on this computer straight away. */
  readonly now = async (): Promise<void> => {
    clearTimeout(this.computerTimer);
    this.computerTimer = undefined;
    if (this.isStopped) return;
    const { text } = this.script;
    try {
      await library.put({ ...this.script });
      if (this.script.text === text) this.unkept = false;
      this.localFailed = false;
    } catch (error) {
      console.error("Could not save on this computer", error);
      this.localFailed = true;
      // Try again soon, in case something was only briefly in the way.
      this.computerTimer ??= window.setTimeout(this.now, 5000);
    }
    this.report();
  };

  /**
   * The Save button. Asks where the first time, and after that saves to the same file. Returns
   * the name of what was downloaded, where the browser can only download.
   */
  async save(copy = false): Promise<string | undefined> {
    await this.now();
    if (!canKeepFiles()) {
      const { text, style } = this.script;
      const name = fileNameFor(titleOf(text), "fountain");
      download(encodeFile(text, style), "text/plain", name);
      this.script.file = { name, text };
      await this.now();
      return name;
    }
    if (!copy && this.script.file?.handle && this.problem !== "file-missing") {
      await this.toFile(true);
      return undefined;
    }
    this.isChoosing = true;
    const handle = await chooseWhereToSave(titleOf(this.script.text)).finally(() => (this.isChoosing = false));
    if (!handle || this.isStopped) return undefined;
    await this.writing;
    if (this.isStopped) return undefined;
    // Chrome has already emptied the file she chose, even if it's the one this script was in. So
    // what was known about it is forgotten, and it's always written.
    this.script.file = { name: handle.name, handle };
    this.problem = undefined;
    await this.toFile(true);
    return undefined;
  }

  /** Brings the file up to date, one write at a time. */
  private toFile(ask: boolean): Promise<void> {
    clearTimeout(this.fileTimer);
    this.fileDue = 0;
    const after = this.writing ?? Promise.resolve();
    const turn = after.then(() => this.writeFile(ask));
    this.writing = turn;
    return turn.finally(() => {
      if (this.writing === turn) this.writing = undefined;
    });
  }

  private async writeFile(ask: boolean) {
    const { file } = this.script;
    if (!file?.handle || this.isStopped) return;
    if (!ask && !this.fileIsBehind && !this.problem) return this.report();
    const { text, style } = this.script;
    const slow = window.setTimeout(() => {
      this.isSlow = true;
      this.report();
    }, SLOW);
    try {
      if (!(await mayWrite(file.handle, ask))) {
        this.problem = "file-asks";
        return;
      }
      const changed = await readIfChanged(file);
      // An empty file has nothing in it to lose.
      if (changed?.text.trim() && changed.text !== text) {
        this.problem = "file-changed";
        return;
      }
      // Save checks that the file still exists even with no edits. Leave a matching file alone.
      if (!changed && file.text === text) {
        this.problem = undefined;
        return;
      }
      if (this.isStopped) return;
      this.script.file = await writeTo(file.handle, text, style);
      this.problem = undefined;
      await this.now();
    } catch (error) {
      console.error("Could not save to the file", error);
      this.problem = fileProblem(error);
    } finally {
      clearTimeout(slow);
      this.isSlow = false;
      this.report();
    }
  }

  /** What the file holds now, if it isn't what this script last knew. */
  async otherVersion(): Promise<ReadFile | undefined> {
    const { file } = this.script;
    return file?.handle ? readIfChanged(file) : undefined;
  }

  /** Settles a file that changed elsewhere. The version not chosen becomes a script of its own. */
  async settle(keep: "here" | "file", other: ReadFile) {
    await setAside(this.script, keep, other);
    this.problem = undefined;
    await this.now();
    if (keep === "here") await this.toFile(true);
  }

  /** A handover needs the latest local record, even if a separate file is safe. */
  async close(handOver: boolean) {
    // Chrome empties the file she chooses, so this window has to be here to fill it.
    if (handOver && this.isChoosing) return false;
    clearTimeout(this.fileTimer);
    await this.now();
    if (this.fileIsBehind && !this.problem) {
      // If this gives up, the file catches up the next time the script is opened.
      const giveUp = new Promise((resolve) => setTimeout(resolve, SLOW));
      await Promise.race([this.toFile(false), giveUp]);
    }
    const blank = !this.script.text.trim() && !this.script.file;
    if (this.localFailed && (handOver || (!blank && !this.fileIsCurrent))) return false;
    this.stop();
    return true;
  }

  /** Cancel callbacks before releasing the lock. */
  stop() {
    this.isStopped = true;
    clearTimeout(this.computerTimer);
    clearTimeout(this.fileTimer);
    removeEventListener("beforeunload", this.warnBeforeLeaving);
    removeEventListener("pagehide", this.now);
    document.removeEventListener("visibilitychange", this.now);
  }
}

/** Keeps both versions: one goes on as this script, and the other joins the list on its own. */
export async function setAside(script: SavedScript, keep: "here" | "file", other: ReadFile) {
  const spare =
    keep === "here"
      ? newScript({ text: other.text, style: other.style, label: "The version from your file" })
      : newScript({ text: script.text, style: script.style, label: "The version from this computer" });
  await library.put(spare);
  script.file = other.file;
  if (keep === "file") {
    script.text = other.text;
    script.style = other.style;
    script.cursor = 0;
    script.changedAt = Date.now();
  }
}
