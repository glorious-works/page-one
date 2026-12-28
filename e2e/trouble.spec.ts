import { expect, test, type Page } from "@playwright/test";
import {
  button, editor, fakeFileWindows, fileText, fillStorage, holdSaveWindow, kept, mendFile, removeFile, savedToFile, spoilFile, startScript, writeFile,
} from "./helpers";

// What happens to her words when the computer is full, the file is in trouble, or both.

const FILE = "The Shed.fountain";
const onlyInFile = (page: Page) => page.getByText(/Saved to your file.*can’t keep a copy/);

/** A script saved to a file, with the cursor at the end of it. */
async function savedScript(page: Page) {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await button(page, "Save").click();
  await expect(savedToFile(page)).toBeVisible();
}

test("a file that went missing can be saved again under the same name", async ({ page }) => {
  await savedScript(page);
  await removeFile(page, FILE);
  await editor(page).pressSequentially(" two");
  await expect(page.getByRole("alert")).toContainText("can’t find your file");
  await button(page, "Save it somewhere").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");
});

test("reopening a missing file warns straight away and cancelling Save keeps the warning", async ({ page }) => {
  await savedScript(page);
  await button(page, "My scripts").click();
  await expect(button(page, /^The Shed/)).toBeVisible();
  await removeFile(page, FILE);
  await button(page, /^The Shed/).click();
  await expect(editor(page)).toContainText("One");
  await expect(page.getByRole("alert")).toContainText("can’t find your file");
  await page.evaluate(() => {
    window.showSaveFilePicker = async () => {
      sessionStorage.setItem("cancelled", "yes");
      throw new DOMException("Cancelled", "AbortError");
    };
  });
  await button(page, /^Save$/).click();
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("cancelled"))).toBe("yes");
  await expect(page.getByRole("alert")).toContainText("can’t find your file");
  await expect(savedToFile(page)).toBeHidden();
  expect((await kept(page))[0]!.text).toBe("Title: The Shed\n\nOne");
});

test("Save checks for a file removed while the script was open, even without edits", async ({ page }) => {
  await savedScript(page);
  await removeFile(page, FILE);
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toContainText("can’t find your file");
  await expect(savedToFile(page)).toBeHidden();
  await button(page, "Save it somewhere").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne");
});

test("on a full computer, saving over the same file never leaves it empty", async ({ page }) => {
  await savedScript(page);
  await fillStorage(page);
  await spoilFile(page);
  await editor(page).pressSequentially(" two");
  await expect(page.getByRole("alert")).toContainText("Not saved on this computer");
  // The file catches up behind the save window, and then choosing it there empties it.
  await mendFile(page);
  const choose = await holdSaveWindow(page);
  await editor(page).pressSequentially(" three");
  await button(page, "Save as a file").click();
  await expect.poll(() => fileText(page, FILE)).toBe("Title: The Shed\n\nOne two three");
  await choose();
  await expect(onlyInFile(page)).toBeVisible();
  await expect.poll(() => fileText(page, FILE)).toBe("Title: The Shed\n\nOne two three");
});

test("on a full computer with a working file, nothing alarms her and she can go home", async ({ page }) => {
  await savedScript(page);
  await fillStorage(page);
  await page.evaluate(() => {
    const alarms: string[] = [];
    const problem = document.querySelector(".problem")!;
    new MutationObserver(() => problem.textContent && alarms.push(problem.textContent)).observe(problem, { childList: true });
    Object.assign(window, { alarms });
  });
  for (const word of [" two", " three"]) {
    await editor(page).pressSequentially(word);
    await expect(onlyInFile(page)).toBeVisible();
  }
  expect(await page.evaluate(() => (window as unknown as { alarms: string[] }).alarms)).toEqual([]);
  // Straight after typing, before the file would have been written by itself.
  await editor(page).pressSequentially(" four");
  await button(page, "My scripts").click();
  await expect(button(page, "New script")).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two three four");
  await button(page, /^The Shed/).click();
  await expect(editor(page)).toContainText("One two three four");
});

test("a full computer still opens a script whose file has changed", async ({ page }) => {
  await savedScript(page);
  await button(page, "My scripts").click();
  await expect(button(page, /^The Shed/)).toBeVisible();
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  await fillStorage(page);
  await button(page, /^The Shed/).click();
  await expect(editor(page)).toContainText("Elsewhere");
  await expect(onlyInFile(page)).toBeVisible();
});

test("a full computer says so when it can't keep both versions", async ({ page }) => {
  await savedScript(page);
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  await editor(page).pressSequentially(" two");
  await expect(button(page, "Choose which to keep")).toBeVisible();
  await fillStorage(page);
  await button(page, "Choose which to keep").click();
  await button(page, "The one in the file").click();
  await expect(page.getByRole("status")).toContainText("Your words are still here");
  await expect(editor(page)).toContainText("One two");
  expect(await fileText(page, FILE)).toContain("Elsewhere");
});

test("with no save window and a full computer, she can leave once she has downloaded it", async ({ page }) => {
  await page.addInitScript(() => {
    Reflect.deleteProperty(window, "showSaveFilePicker");
    Reflect.deleteProperty(window, "showOpenFilePicker");
  });
  await startScript(page);
  await fillStorage(page);
  await page.keyboard.type("The Shed\n\nOne");
  await expect(page.getByRole("alert")).toContainText("Not saved on this computer");
  const downloading = page.waitForEvent("download");
  await button(page, "Save as a file").click();
  await downloading;
  await expect(onlyInFile(page)).toBeVisible();
  await button(page, "My scripts").click();
  await expect(button(page, "New script")).toBeVisible();
});

test("a file left empty never empties the script, and gets her words back", async ({ page }) => {
  await savedScript(page);
  await button(page, "My scripts").click();
  await expect(button(page, /^The Shed/)).toBeVisible();
  await writeFile(page, FILE, "");
  await button(page, /^The Shed/).click();
  await expect(editor(page)).toContainText("One");
  await expect.poll(() => fileText(page, FILE)).toBe("Title: The Shed\n\nOne");
  // And the same while she is writing.
  await writeFile(page, FILE, "");
  await editor(page).pressSequentially(" two");
  await expect.poll(() => fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");
});

async function failedFirstSave(page: Page) {
  await fakeFileWindows(page);
  await startScript(page);
  await page.keyboard.type("The Shed\n\nOne");
  await spoilFile(page, "after choosing");
  await button(page, "Save").click();
  await expect(page.getByRole("alert")).toContainText("Not saved to your file");
}

test("retrying a failed first save checks for new words before writing", async ({ page }) => {
  await failedFirstSave(page);
  await mendFile(page);
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  await button(page, "Try again").click();
  await expect(button(page, "Choose which to keep")).toBeVisible();
  expect(await fileText(page, FILE)).toContain("Elsewhere");
  await button(page, "Choose which to keep").click();
  await button(page, "The one here").click();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne");
  expect((await kept(page)).map((script) => script.text)).toContain("Title: The Shed\n\nElsewhere");
});

async function reopenConflict(page: Page, full = false) {
  await failedFirstSave(page);
  await button(page, "My scripts").click();
  await expect(button(page, "Open a script")).toBeVisible();
  await mendFile(page);
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  if (full) await fillStorage(page);
  await button(page, "Open a script").click();
  await expect(page.getByRole("dialog")).toContainText("Two versions");
  expect(await fileText(page, FILE)).toContain("Elsewhere");
}

test("dismissing a conflict after a failed first save leaves both versions intact", async ({ page }) => {
  await reopenConflict(page);
  await page.keyboard.press("Escape");
  await expect(button(page, "Choose which to keep")).toBeVisible();
  await button(page, "My scripts").click();
  await expect(button(page, /^The Shed/)).toBeVisible();
  expect(await fileText(page, FILE)).toContain("Elsewhere");
  expect((await kept(page))[0]!.text).toBe("Title: The Shed\n\nOne");
});

test("when there is no room for a spare copy, reopening cannot overwrite either version", async ({ page }) => {
  await reopenConflict(page, true);
  await button(page, "The one in the file").click();
  await expect(editor(page)).toContainText("One");
  await expect(button(page, "Choose which to keep")).toBeVisible();
  expect(await fileText(page, FILE)).toContain("Elsewhere");
  expect((await kept(page))[0]!.text).toBe("Title: The Shed\n\nOne");
});

test("opening a file never replaces it with a script that once failed to save there", async ({ page }) => {
  await reopenConflict(page);
  await button(page, "The one in the file").click();
  await expect(editor(page)).toContainText("Elsewhere");
  expect((await kept(page)).map((script) => script.text).sort()).toEqual([
    "Title: The Shed\n\nElsewhere",
    "Title: The Shed\n\nOne",
  ]);
});

test("pressing a script twice while its file is slow just opens it", async ({ page }) => {
  await savedScript(page);
  await button(page, "My scripts").click();
  await expect(button(page, /^The Shed/)).toBeVisible();
  await page.evaluate(() => {
    const real = FileSystemFileHandle.prototype.getFile;
    FileSystemFileHandle.prototype.getFile = async function () {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return real.call(this);
    };
  });
  await button(page, /^The Shed/).dblclick();
  await expect(editor(page)).toContainText("One");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("choosing the version in the file while writing opens it straight away", async ({ page }) => {
  await savedScript(page);
  await writeFile(page, FILE, "Title: The Shed\n\nElsewhere");
  await editor(page).pressSequentially(" two");
  await button(page, "Choose which to keep").click();
  await button(page, "The one in the file").click();
  await expect(editor(page)).toContainText("Elsewhere");
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("a script isn't handed over while its save window is open", async ({ page, context }) => {
  await savedScript(page);
  await removeFile(page, FILE);
  await editor(page).pressSequentially(" two");
  await expect(button(page, "Save it somewhere")).toBeVisible();
  const choose = await holdSaveWindow(page);
  await button(page, "Save it somewhere").click();
  const other = await context.newPage();
  await other.goto(page.url());
  await button(other, "Use it here instead").click();
  await expect(other.getByRole("dialog")).toContainText("Save and close");
  await choose();
  await expect(savedToFile(page)).toBeVisible();
  expect(await fileText(page, FILE)).toBe("Title: The Shed\n\nOne two");
});
