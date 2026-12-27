import { expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";

export const sample = readFileSync(
  new URL("../src/fixtures/the-last-biscuit.fountain", import.meta.url),
  "utf8",
);

export const editor = (page: Page) => page.getByRole("textbox", { name: "Your script" });
export const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name });

export const savedToFile = (page: Page) => page.getByText("Saved to your file", { exact: true });

/** Fails the test on any error, and on any request that leaves the app's own address. */
export function watch(page: Page, options: { allow?: RegExp; host?: string } = {}) {
  const { host = "localhost:3221" } = options;
  const problems: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && !options.allow?.test(message.text())) problems.push(message.text());
  });
  page.on("pageerror", (error) => problems.push(error.message));
  page.on("request", (request) => {
    const url = new URL(request.url());
    if (!["blob:", "data:"].includes(url.protocol) && url.host !== host) problems.push(`Request to ${url}`);
  });
  return problems;
}

/** Starts a script and leaves the cursor in its title. */
export async function startScript(page: Page) {
  await page.goto("./");
  await button(page, "New script").click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
}

/** Every script kept on this computer, newest first, read from the database itself. */
export const kept = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<{ id: string; text: string }[]>((resolve, reject) => {
        const request = indexedDB.open("screenplay-scripts");
        request.onerror = () => reject(request.error);
        request.onsuccess = () => {
          const all = request.result.transaction("scripts").objectStore("scripts").getAll();
          all.onsuccess = () => {
            request.result.close();
            resolve(all.result.sort((a, b) => b.changedAt - a.changedAt));
          };
        };
      }),
  );

/**
 * A test can't click the computer's own file window, so this answers for it with a real file in
 * the browser's private storage. Everything after the window is the app's own code and Chrome's.
 */
export async function fakeFileWindows(page: Page) {
  await page.addInitScript(() => {
    const get = async (name: string, create: boolean) =>
      (await navigator.storage.getDirectory()).getFileHandle(name, { create });
    const w = window as unknown as Record<string, unknown>;
    // Chrome empties the file she chooses before the app is given it, so this does too.
    w.showSaveFilePicker = async ({ suggestedName }: { suggestedName: string }) => {
      const handle = await get(suggestedName, true);
      await (await handle.createWritable()).close();
      return handle;
    };
    w.showOpenFilePicker = async () => [await get(sessionStorage.getItem("choose")!, false)];
  });
}

export const fileText = (page: Page, name: string) =>
  page.evaluate(async (name) => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle(name);
    // Read as it really is: text() would quietly drop a byte order mark.
    const bytes = await (await handle.getFile()).arrayBuffer();
    return new TextDecoder("utf-8", { ignoreBOM: true }).decode(bytes);
  }, name);

export async function writeFile(page: Page, name: string, text: string) {
  await page.evaluate(
    async ([name, text]) => {
      const handle = await (await navigator.storage.getDirectory()).getFileHandle(name!, { create: true });
      const writable = await handle.createWritable();
      await writable.write(text!);
      await writable.close();
      sessionStorage.setItem("choose", name!);
    },
    [name, text],
  );
}

export const removeFile = (page: Page, name: string) =>
  page.evaluate(async (name) => (await navigator.storage.getDirectory()).removeEntry(name), name);

/** From now on this computer won't store anything. */
export const fillStorage = (page: Page) =>
  page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });

/** Makes writing to any file fail until `mendFile`: from now, or from when she next chooses one. */
export const spoilFile = (page: Page, when: "now" | "after choosing" = "now") =>
  page.evaluate((when) => {
    const real = FileSystemFileHandle.prototype.createWritable;
    const spoil = () => {
      FileSystemFileHandle.prototype.createWritable = () =>
        Promise.reject(new DOMException("No", "NoModificationAllowedError"));
    };
    Object.assign(window, { mend: () => (FileSystemFileHandle.prototype.createWritable = real) });
    if (when === "now") return spoil();
    const choose = window.showSaveFilePicker!;
    window.showSaveFilePicker = async (options) => {
      const handle = await choose(options);
      spoil();
      return handle;
    };
  }, when);
export const mendFile = (page: Page) => page.evaluate(() => (window as unknown as { mend(): void }).mend());

/** Keeps the next save window open until the function this gives back is called. */
export async function holdSaveWindow(page: Page) {
  await page.evaluate(() => {
    const choose = window.showSaveFilePicker!;
    const held = new Promise<void>((resolve) => Object.assign(window, { letChoose: resolve }));
    window.showSaveFilePicker = async (options) => {
      await held;
      return choose(options);
    };
  });
  return () => page.evaluate(() => (window as unknown as { letChoose(): void }).letChoose());
}
