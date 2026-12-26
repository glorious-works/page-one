import { expect, test } from "@playwright/test";
import { button, editor, fakeFileWindows, kept, sample, watch, writeFile } from "./helpers";

test("the cast fills in from the script, travels in the file, and survives a new name", async ({ page }) => {
  const problems = watch(page);
  await fakeFileWindows(page);
  await page.goto("./");
  await writeFile(page, "script.fountain", sample);
  await button(page, "Open a script").click();
  await button(page, "Cast").click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["ROBOT 1", "ROBOT 2", "EVERYONE", "NARRATOR"]);

  // The first box is ready to type in, and Enter goes on to the next.
  await page.keyboard.type("A robot who wants the biscuit");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Friend One");
  await page.keyboard.press("Enter");
  await page.keyboard.type("Another robot");
  const comment =
    "/* Cast\n\nROBOT 1\nWho are they: A robot who wants the biscuit\nPlayed by: Friend One\n\nROBOT 2\nWho are they: Another robot\n\n*/\n\n";
  await expect.poll(async () => (await kept(page))[0]!.text).toBe(sample.replace("INT.KITCHEN", `${comment}INT.KITCHEN`));

  // Undo goes back one box at a time.
  const robot2 = page.getByLabel("ROBOT 2: Who are they?");
  await page.keyboard.press("Control+z");
  await expect(robot2).toHaveValue("");
  await expect(page.getByLabel("ROBOT 1: Played by")).toHaveValue("Friend One");
  await page.keyboard.press("Control+y");
  await expect(robot2).toHaveValue("Another robot");

  // None of it shows on the page she writes on.
  await button(page, /^Script$/).click();
  await expect(editor(page)).not.toContainText("Friend One");
  await editor(page).getByText("EVERYONE").click();
  await page.keyboard.press("End");
  await page.keyboard.type("S");
  await button(page, "Cast").click();
  await page.getByLabel("EVERYONES: Played by").fill("Friend Two");

  // A different name for a character leaves the details behind, but not lost.
  await button(page, /^Script$/).click();
  await editor(page).getByText("EVERYONES").click();
  await page.keyboard.press("End");
  await page.keyboard.press("Backspace");
  await button(page, "Cast").click();
  await expect(page.getByRole("heading", { name: "Not in the script now" })).toBeVisible();
  await expect(page.getByText("Played by Friend Two")).toBeVisible();
  await button(page, /^EVERYONE$/).click();
  await expect(page.getByLabel("EVERYONE: Played by")).toHaveValue("Friend Two");
  await expect(page.getByRole("heading", { name: "Not in the script now" })).toBeHidden();

  // Undoing a change to the script shows the script.
  await page.keyboard.press("Control+z");
  await expect(page.getByText("Played by Friend Two")).toBeVisible();
  await page.keyboard.press("Control+z");
  await expect(editor(page)).toBeVisible();
  await expect(editor(page)).toContainText("EVERYONES");
  expect(problems).toEqual([]);
});

test("an empty cast page says how to fill it", async ({ page }) => {
  await page.goto("./");
  await button(page, "New script").click();
  await button(page, "Cast").click();
  await expect(page.getByText("Nobody is talking yet.")).toBeVisible();
});
