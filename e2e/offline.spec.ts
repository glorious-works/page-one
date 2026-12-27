import { expect, test, type Page } from "@playwright/test";
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import app from "../app.json" with { type: "json" };
import { button, editor, sample, watch } from "./helpers";

// Each test has the app on a server of its own, so that the server can really go away.
let folder: string;
let server: ChildProcess;
let host: string;
const home = () => `http://${host}/${app.slug}/`;

test.beforeEach(async ({}, { parallelIndex }) => {
  const port = 3300 + parallelIndex;
  host = `localhost:${port}`;
  folder = mkdtempSync(join(tmpdir(), "offline-"));
  cpSync("out", folder, { recursive: true });
  server = spawn("node", ["e2e/serve.mjs", String(port), folder]);
  await new Promise((resolve) => server.stdout!.once("data", resolve));
});
test.afterEach(() => {
  server.kill();
  rmSync(folder, { recursive: true });
});

const everythingKept = (page: Page) =>
  page.waitForFunction(() => navigator.serviceWorker.controller?.state === "activated");

test("after one visit it opens, edits and makes a PDF with the network off", async ({ page, context }) => {
  await page.goto(home());
  await everythingKept(page);
  await page.close();
  server.kill();
  await new Promise((resolve) => server.once("close", resolve));

  const offline = await context.newPage();
  const problems = watch(offline, { host });
  await offline.goto(home());
  await button(offline, "New script").click();
  await expect(offline.getByLabel("Title", { exact: true })).toBeFocused();
  await offline.keyboard.type("No Wifi");
  await editor(offline).click();
  await offline.keyboard.type("int. shed. night");
  await offline.keyboard.press("Enter");
  await offline.keyboard.type("It is **dark** and *quiet* 🤔");
  await expect(offline.getByText("Saved on this computer")).toBeVisible();
  const downloading = offline.waitForEvent("download");
  await button(offline, "Make a PDF").click();
  expect((await downloading).suggestedFilename()).toBe("No Wifi.pdf");

  // The address of the script itself works too.
  await offline.reload();
  await expect(editor(offline)).toContainText("It is dark and quiet 🤔");
  // Looking for a new version is the one thing that can't work, and it isn't a problem.
  expect(problems.filter((problem) => !/sw\.js/.test(problem))).toEqual([]);
});

test("a new version waits until the app is next opened", async ({ page, context }) => {
  await page.goto(home());
  await everythingKept(page);

  const put = (name: string, from: string | RegExp, to: string) =>
    writeFileSync(join(folder, name), readFileSync(join(folder, name), "utf8").replace(from, to));
  put("index.html", "</title>", " two</title>");
  put("index.html", 'id="app"', 'id="app" data-version="two"');
  put("sw.js", /VERSION = "\w+"/, 'VERSION = "two"');

  const version = (page: Page) => page.locator("#app").getAttribute("data-version");
  await button(page, "New script").click();
  await expect(page.getByLabel("Title", { exact: true })).toBeFocused();
  await page.reload();
  await expect.poll(
    () => page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration())?.waiting),
    { timeout: 10_000 },
  ).toBe(true);
  await page.reload();
  await expect(page.getByLabel("Title", { exact: true })).toBeVisible();
  expect(await version(page)).toBe(null);

  await page.close();
  await expect(async () => {
    const next = await context.newPage();
    await next.goto(home());
    const now = await version(next);
    await next.close();
    expect(now).toBe("two");
  }).toPass({ timeout: 10_000 });
});

test("it can be installed, and opens scripts from the Files app", async ({ page }) => {
  const problems = watch(page, { host });
  await page.addInitScript(() => {
    // Stands in for the Files app, which a test can't click in.
    Object.defineProperty(window, "launchQueue", {
      value: { setConsumer: (consumer: unknown) => Object.assign(window, { launch: consumer }) },
    });
  });
  await page.goto(home());
  const manifest = await page.evaluate(async () => {
    const link = document.querySelector<HTMLLinkElement>("link[rel=manifest]")!;
    return (await fetch(link.href)).json();
  });
  for (const icon of manifest.icons) {
    expect((await page.request.get(new URL(icon.src, home()).href)).status(), icon.src).toBe(200);
  }
  expect(manifest.icons.map((icon: { sizes: string }) => icon.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));
  expect(manifest.icons.map((icon: { purpose?: string }) => icon.purpose)).toContain("maskable");
  expect(manifest.file_handlers[0]).toEqual({ action: `/${app.slug}/`, accept: { "text/x-fountain": [".fountain"] } });
  const session = await page.context().newCDPSession(page);
  const { installabilityErrors } = await session.send("Page.getInstallabilityErrors");
  // Tests run in a private window, which is the only thing in the way.
  expect(installabilityErrors.map(({ errorId }) => errorId).filter((id) => id !== "in-incognito")).toEqual([]);

  await page.evaluate(async (text) => {
    const handle = await (await navigator.storage.getDirectory()).getFileHandle("biscuit.fountain", { create: true });
    const writable = await handle.createWritable();
    await writable.write(text);
    await writable.close();
    (window as unknown as { launch(params: object): void }).launch({ files: [handle] });
  }, sample);
  await expect(editor(page)).toContainText("EXCUSE ME!");
  await expect(page.getByText("Saved to your file", { exact: true })).toBeVisible();
  expect(problems).toEqual([]);
});
