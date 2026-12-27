import { expect, test } from "@playwright/test";
import { button, editor, fakeFileWindows, fileText, kept, sample, savedToFile, startScript, watch, writeFile } from "./helpers";

const FILE = "The Shed.fountain";

test("reloading in the middle of a sentence brings back what was typed", async ({ page }) => {
  await startScript(page);
  await page.keyboard.type("\n\nThe door opens and behind it is");
  await page.waitForTimeout(1000);
  await page.keyboard.type(" a");
  await page.reload();
  await expect(editor(page)).toContainText("The door opens and behind it is");
  await expect(editor(page)).toBeFocused();
  // And the cursor is where she left it.
  await page.keyboard.type(" cat");
  await expect(editor(page)).toContainText(/behind it is( a)? cat/);
});

test("nothing is lost by going straight home", async ({ page }) => {
  await startScript(page);
  await page.keyboard.type("Quick\n\nOne line");
  await button(page, "My scripts").click();
  await button(page, /^Quick/i).click();
  await expect(editor(page)).toContainText("One line");
});

test("Save asks where once, then changes go to the same file by themselves", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await expect(page.getByText("Saved on this computer")).toBeVisible();
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne");

  await editor(page).pressSequentially(" two");
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");

  // The file is remembered, so after a reload it carries on without asking.
  await page.reload();
  await editor(page).press("End");
  await editor(page).pressSequentially(" three");
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two three");
});

test("a failed save says so, keeps the text, and one button tries again", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();

  await page.evaluate(() => {
    const real = FileSystemFileHandle.prototype.createWritable;
    FileSystemFileHandle.prototype.createWritable = () => Promise.reject(new DOMException("No", "NoModificationAllowedError"));
    Object.assign(window, { mend: () => (FileSystemFileHandle.prototype.createWritable = real) });
  });
  await editor(page).pressSequentially(" two");
  await expect(page.getByRole("alert")).toContainText("Not saved to your file");
  await expect(savedToFile(page)).toBeHidden();
  await expect(editor(page)).toContainText("One two");
  expect((await kept(page))[0]!.text).toBe("Title: The Shed\n\nOne two");
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne");

  await page.evaluate(() => (window as unknown as { mend(): void }).mend());
  await button(page, "Try again").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");
});

test("when this computer can't store anything, it says so and offers a file", async ({ page }) => {
  await startScript(page);
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => {
      throw new DOMException("Full", "QuotaExceededError");
    };
  });
  await page.keyboard.type("Hello");
  await expect(page.getByRole("alert")).toContainText("Not saved on this computer");
  await expect(button(page, "Save as a file")).toBeVisible();
});

test("a file changed elsewhere is never replaced without asking, and both versions are kept", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
  await writeFile(page, FILE, "Title: The Shed\n\nFrom another computer");

  await editor(page).pressSequentially(" two");
  await expect(page.getByRole("alert")).toContainText("changed somewhere else");
  expect(await fileText(page, FILE)).toContain("From another computer");
  await button(page, "Choose which to keep").click();
  await button(page, "The one here").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");
  expect((await kept(page)).map((script) => script.text).sort()).toEqual([
    "Title: The Shed\n\nFrom another computer",
    "Title: The Shed\n\nOne two",
  ]);
});

test("opening a file and leaving it alone changes nothing in it", async ({ page }) => {
  const problems = watch(page);
  await fakeFileWindows(page);
  await page.goto("./");
  const windows = `\uFEFF${sample.replaceAll("\n", "\r\n")}`;
  await writeFile(page, "Biscuit.fountain", windows);
  await button(page, "Open a script").click();
  await expect(editor(page)).toContainText("ROBOT 1 sits at the table");
  await editor(page).press("ArrowDown");
  await button(page, "Save").click();
  await page.waitForTimeout(1500);
  expect(await fileText(page, "Biscuit.fountain")).toBe(windows);

  // Opening the same file again goes back to the same script, not a second copy.
  await button(page, "My scripts").click();
  await button(page, "Open a script").click();
  await expect(editor(page)).toBeVisible();
  expect(await kept(page)).toHaveLength(1);
  expect(problems).toEqual([]);
});

test("removing a script asks first and says whether a file still exists", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await button(page, "My scripts").click();
  await button(page, "Remove The Shed").click();
  await expect(page.getByRole("dialog")).toContainText("only on this computer");
  await expect(button(page, "Keep it")).toBeFocused();
  await button(page, "Keep it").click();

  await button(page, /^The Shed/).click();
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
  await button(page, "My scripts").click();
  await button(page, "Remove The Shed").click();
  await expect(page.getByRole("dialog")).toContainText(`“${FILE}” is still where you saved it`);
  await button(page, "Remove it").click();
  await expect(button(page, /^The Shed/)).toHaveCount(0);
  expect(await fileText(page, FILE)).toContain("One");
});

test("two windows can't write the same script at once", async ({ page, context }) => {
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await expect(page.getByText("Saved on this computer")).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(other.getByRole("dialog")).toContainText("open in another window");
  await button(other, "Use it here instead").click();
  await expect(editor(other)).toContainText("One");
  await expect(page.getByRole("dialog")).toContainText("open in another window");
  await editor(other).pressSequentially(" two");
  await expect(other.getByText("Saved on this computer")).toBeVisible();
  expect((await kept(other))[0]!.text).toBe("Title: The Shed\n\nOne two");
});

test("without a save window, Save downloads the file and Open uses a file chooser", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "showSaveFilePicker");
    Reflect.deleteProperty(window, "showOpenFilePicker");
  });
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  const download = page.waitForEvent("download");
  await button(page, "Save").click();
  expect((await download).suggestedFilename()).toBe(FILE);
  await expect(page.getByText("Saved on this computer")).toBeVisible();

  await button(page, "My scripts").click();
  const chooser = page.waitForEvent("filechooser");
  await button(page, "Open a script").click();
  await (await chooser).setFiles({ name: "other.fountain", mimeType: "text/plain", buffer: Buffer.from("INT. ATTIC") });
  await expect(editor(page)).toContainText("INT. ATTIC");
});

test("typing goes on in the same place after pressing Save, or missing a button", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await editor(page).click();
  await page.keyboard.type("One");
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
  await page.keyboard.type(" two");
  // The bench, below the last button.
  await page.mouse.click(1150, 700);
  await page.keyboard.type(" three");
  // The gap at the edge of the page.
  await page.mouse.click(226, 400);
  await page.keyboard.type(" four");
  await expect.poll(async () => (await kept(page))[0]?.text).toBe("One two three four");
});

test("an old home card checks both latest versions before replacing either", async ({ page, context }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
  const oldHome = await context.newPage();
  await oldHome.goto("./");
  const card = button(oldHome, /^The Shed/);
  await expect(card).toBeVisible();
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  await editor(page).pressSequentially(" more");
  await expect(page.getByRole("alert")).toContainText("changed somewhere else");
  await button(page, "My scripts").click();
  await expect(button(page, "New script")).toBeVisible();

  await card.click();
  await expect(oldHome.getByRole("dialog")).toContainText("Two versions");
  await button(oldHome, "The one in the file").click();
  await expect(editor(oldHome)).toContainText("Elsewhere");
  await oldHome.reload();
  await expect(editor(oldHome)).toContainText("Elsewhere");
  expect((await kept(oldHome)).map((s) => s.text).sort()).toEqual([
    "Title: The Shed\n\nElsewhere",
    "Title: The Shed\n\nOne more",
  ]);
});

test("failed storage keeps the editor through Back and a cancelled rescue", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await expect(page.getByText("Saved on this computer")).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException("Full", "QuotaExceededError"); };
    const pick = window.showSaveFilePicker;
    window.showSaveFilePicker = async () => {
      window.showSaveFilePicker = pick;
      throw new DOMException("Cancelled", "AbortError");
    };
  });
  await editor(page).pressSequentially(" more");
  await expect(page.getByRole("alert")).toContainText("Not saved on this computer");
  await page.goBack();
  await button(page, "Keep writing").click();
  await expect(editor(page)).toContainText("One more");
  await button(page, "My scripts").click();
  await button(page, "Save a copy").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(editor(page)).toContainText("One more");
  await button(page, "Save as a file").click();
  await expect(page.getByText(/Saved to your file.*can’t keep a copy/)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne more");
  await button(page, "My scripts").click();
  await expect(button(page, "New script")).toBeVisible();
});

test("taking over waits for the last words even before the save timer runs", async ({ page, context }) => {
  await startScript(page);
  await page.keyboard.type("The Shed\n\nLocked");
  await expect(page.getByText("Saved on this computer")).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  const take = button(other, "Use it here instead");
  await expect(take).toBeVisible();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1500));
  await page.keyboard.insertText(" until dawn");
  await expect(page.getByText("Saving…")).toBeVisible();
  await take.click();
  await expect(editor(other)).toContainText("Locked until dawn");
  await other.reload();
  await expect(editor(other)).toContainText("Locked until dawn");
});

test("a centred line with a trailing note leaves every script accessible", async ({ page }) => {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("Earlier\n\nOne");
  await button(page, "My scripts").click();
  await expect(button(page, "Open a script")).toBeVisible();
  const text = "Title: Later\n\n> THE END < [[check this]]";
  await writeFile(page, FILE, text);
  await button(page, "Open a script").click();
  await expect(editor(page)).toContainText("THE END");
  await button(page, "My scripts").click();
  await expect(button(page, /^Later/)).toBeVisible();
  await page.reload();
  await expect(button(page, /^Earlier/)).toBeVisible();
  await expect(button(page, /^Later/)).toBeVisible();
  expect(await fileText(page, FILE)).toBe(text);
});

test("a failed handover keeps the only current copy open", async ({ page, context }) => {
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await expect(page.getByText("Saved on this computer")).toBeVisible();
  const other = await context.newPage();
  await other.goto(page.url());
  await expect(button(other, "Use it here instead")).toBeVisible();
  await page.evaluate(() => {
    IDBObjectStore.prototype.put = () => { throw new DOMException("Full", "QuotaExceededError"); };
  });
  await page.keyboard.insertText(" more");
  await button(other, "Use it here instead").click();
  await expect(other.getByRole("dialog")).toContainText("Save and close");
  await expect(editor(page)).toContainText("One more");
  await editor(page).pressSequentially(" line");
  await expect(editor(page)).toContainText("One more line");
});
