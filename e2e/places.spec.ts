import { expect, test, type Page } from "@playwright/test";
import { button, editor, kept, startScript, watch } from "./helpers";

const offered = (page: Page) => page.locator(".name-list li");
const text = async (page: Page) => (await kept(page))[0]?.text;

test("headings are finished from the keyboard with places and times she has used", async ({ page }) => {
  const problems = watch(page);
  await startScript(page);
  const { keyboard } = page;
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  await keyboard.type("int. the lamp room - n");
  await expect(offered(page)).toHaveText(["NIGHT"]);
  await keyboard.press("Tab");
  await keyboard.type("A lantern flickers.");
  await keyboard.press("Enter");

  // Back to a place, at the time it was before.
  await keyboard.type("int. ");
  await expect(offered(page)).toHaveText(["THE LAMP ROOM"]);
  await keyboard.press("Tab");
  await expect(offered(page).first()).toHaveText("NIGHT");
  await keyboard.press("Tab");
  await keyboard.type("It goes out.");
  await keyboard.press("Enter");

  // In her own words, it's only offered, and Enter leaves it as it is.
  await keyboard.type("outside the lighthouse");
  await expect(offered(page)).toHaveText([/EXT\. THE LIGHTHOUSE/]);
  await keyboard.press("Enter");
  await keyboard.type("Inside the box is a key.");
  await expect(offered(page)).toHaveCount(0);
  await expect
    .poll(() => text(page))
    .toBe(
      "INT. THE LAMP ROOM - NIGHT\n\nA lantern flickers.\n\nINT. THE LAMP ROOM - NIGHT\n\nIt goes out.\n\noutside the lighthouse\n\nInside the box is a key.",
    );
  expect(problems).toEqual([]);
});

test("the Scene button remembers a place is outside, and what time it was", async ({ page }) => {
  await startScript(page);
  const { keyboard } = page;
  await keyboard.press("Enter");
  await keyboard.press("Enter");
  await keyboard.type("ext. shed - night\nRain.\n");
  await button(page, /^Scene/).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: "Night", exact: true })).toBeChecked();
  await expect(dialog.getByRole("radio", { name: "Inside" })).toBeChecked();
  await button(page, /^SHED$/).click();
  await expect(dialog.getByRole("radio", { name: "Outside" })).toBeChecked();
  await page.getByLabel("Where?").fill("the attic");
  await expect(dialog.getByRole("radio", { name: "Inside" })).toBeChecked();

  // Once she has said, the place doesn't change it.
  await dialog.getByText("Outside", { exact: true }).click();
  await page.getByLabel("Where?").fill("the cellar");
  await expect(dialog.getByRole("radio", { name: "Outside" })).toBeChecked();
  await dialog.getByText("Later", { exact: true }).click();
  await button(page, "Add the scene").click();
  await expect(editor(page)).toContainText("EXT. THE CELLAR - LATER");
});

test("the locations page fills in from the script, and undo comes back to it", async ({ page }) => {
  const problems = watch(page);
  await startScript(page);
  const { keyboard } = page;
  await keyboard.press("Enter");
  await keyboard.press("Enter");
  await button(page, "Locations").click();
  await expect(page.getByText("Nowhere yet.")).toBeVisible();
  await button(page, /^Script$/).click();
  await keyboard.type("int. shed - day\nDust.\next. lane - day\nRain.\nint. the shed - night\nOwls.");
  await button(page, "Locations").click();
  await expect(page.getByRole("heading", { level: 2 })).toHaveText(["SHED", "LANE"]);
  await expect(page.getByText("Inside, scenes 1 and 3")).toBeVisible();
  await keyboard.type("Dusty");
  await keyboard.press("Enter");
  await keyboard.type("Our shed");
  await expect
    .poll(() => text(page))
    .toMatch(/^\/\* Locations\n\nSHED\nWhat is it like: Dusty\nFilmed at: Our shed\n\n\*\/\n\nINT\. SHED - DAY\n/);

  await button(page, /^Script$/).click();
  await expect(editor(page)).not.toContainText("Our shed");
  await button(page, "Undo").click();
  await expect(page.getByLabel("SHED: Filmed at")).toHaveValue("");
  await expect(page.getByLabel("SHED: What’s it like?")).toHaveValue("Dusty");
  expect(problems).toEqual([]);
});
