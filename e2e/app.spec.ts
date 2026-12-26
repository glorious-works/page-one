import { expect, test } from "@playwright/test";
import app from "../app.json" with { type: "json" };

test("opens under the live security policy with nothing blocked", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));

  await page.goto("./");

  await expect(page).toHaveTitle(app.name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${app.name}.`);
  expect(errors).toEqual([]);
});
