import { expect, test } from "@playwright/test";
import { button, editor, kept, startScript, watch } from "./helpers";

test("a scene typed with only the keyboard is correct Fountain", async ({ page }) => {
  const problems = watch(page);
  await startScript(page);
  await page.keyboard.type("The Shed\nA Writer\n");
  await page.keyboard.type("int. shed - night\nTwo robots look at a noise\nROBOT 1\n(whispering\nWhat was that?\n");
  await page.keyboard.press("Tab");
  await page.keyboard.type("robot 2\nA cat 🐈\nThe cat runs off\nrobot 2\nTold you ♪\next. garden - day\n");
  await expect
    .poll(async () => (await kept(page))[0]?.text)
    .toBe(
      [
        "Title: The Shed",
        "Author: A Writer",
        "",
        "INT. SHED - NIGHT",
        "",
        "Two robots look at a noise",
        "",
        "ROBOT 1",
        "(whispering)",
        "What was that?",
        "",
        "ROBOT 2",
        "A cat 🐈",
        "",
        "The cat runs off",
        "",
        "ROBOT 2",
        "Told you ♪",
        "",
        "EXT. GARDEN - DAY",
        "",
        "",
      ].join("\n"),
    );
  await expect(editor(page)).toContainText("(CONT’D)");
  expect(problems).toEqual([]);
});

test("a scene made with only the buttons is correct Fountain", async ({ page }) => {
  await startScript(page);
  const write = (text: string) => page.keyboard.insertText(text);

  await button(page, /^Scene/).click();
  await page.getByText("Outside", { exact: true }).click();
  await page.getByLabel("Where?").fill("the beach");
  await page.getByText("Morning", { exact: true }).click();
  await expect(page.getByText("EXT. THE BEACH - MORNING")).toBeVisible();
  await button(page, "Add the scene").click();
  await write("A crab waves");
  await button(page, /^Character/).click();
  await write("crab");
  await button(page, /^Direction/).click();
  await write("shyly");
  await editor(page).press("Enter");
  await write("Hello");
  await button(page, /^Action/).click();
  await write("Nobody waves back");
  await button(page, /^Character/).click();
  await page.getByRole("option", { name: "CRAB" }).click();
  await write("Oh");
  await button(page, /^Voice-over/).click();
  await button(page, /^Together/).click();
  await write("gull");
  await editor(page).press("Enter");
  await write("Oh");
  await button(page, /^Cut to/).click();
  await expect
    .poll(async () => (await kept(page))[0]?.text)
    .toBe(
      "EXT. THE BEACH - MORNING\n\nA crab waves\n\nCRAB\n(shyly)\nHello\n\nNobody waves back\n\nCRAB (V.O.)\nOh\n\nGULL ^\nOh\n\nCUT TO:\n\n",
    );

  // The scene is in the list down the side, and undo takes back what a button did.
  await expect(page.getByRole("navigation", { name: "Scenes" }).getByRole("button")).toHaveText([/1.*THE BEACH/]);
  await button(page, "Undo").click();
  await expect(editor(page)).not.toContainText("CUT TO:");
  await button(page, "Redo").click();
  await expect(editor(page)).toContainText("CUT TO:");
});

test("the scene list goes to a scene", async ({ page }) => {
  await startScript(page);
  await page.keyboard.type("\n\n");
  for (const place of ["attic", "bath", "cellar"]) {
    await page.keyboard.type(`int. ${place} - day\n${"Something happens.\n".repeat(12)}`);
  }
  const scenes = page.getByRole("navigation", { name: "Scenes" });
  await expect(scenes.getByRole("button", { name: /CELLAR/ })).toHaveAttribute("aria-current", "true");
  await scenes.getByRole("button", { name: /ATTIC/ }).click();
  await expect(editor(page).getByText("INT. ATTIC - DAY")).toBeInViewport();
  await expect(scenes.getByRole("button", { name: /ATTIC/ })).toHaveAttribute("aria-current", "true");
});

test("a direction needs a speech, and the button says so", async ({ page }) => {
  await startScript(page);
  await editor(page).click();
  await button(page, /^Direction/).click();
  await expect(page.getByRole("status")).toContainText("Press Character first");
});

test("the browser checks spelling in British English", async ({ page }) => {
  await startScript(page);
  await expect(editor(page)).toHaveAttribute("spellcheck", "true");
  await expect(editor(page)).toHaveAttribute("lang", "en-GB");
});

test("zoom keeps scene navigation, writing tools and export within reach", async ({ page }) => {
  await startScript(page);
  await page.keyboard.type("The Bell\n\nint. tower - day\nA bell rings.\nextraneous");
  await page.keyboard.press("Enter");
  await page.keyboard.type("ext. field - day\nPIP\nWhere?");
  for (const width of [800, 640, 390, 320]) {
    await page.setViewportSize({ width, height: width === 640 ? 360 : 568 });
    await expect(button(page, /^Scenes$/)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
    for (const control of [button(page, "Make a PDF"), button(page, /^Cut to/), button(page, /^Off screen/)]) {
      await expect(control).toBeVisible();
      const box = await control.boundingBox();
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
    }
  }
  await button(page, /^Scenes$/).press("Enter");
  await page.getByRole("dialog").getByRole("button", { name: /TOWER/ }).press("Enter");
  await expect(editor(page)).toBeFocused();
  await expect(editor(page).locator(".is-here")).toContainText("TOWER");
  await button(page, /^Script$/).focus();
  await page.keyboard.press("Tab");
  await expect(button(page, "Cast")).toBeFocused();
  await expect(button(page, "Cast")).toHaveCSS("outline-color", "rgb(20, 42, 122)");
});
