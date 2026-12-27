import { expect, test } from "@playwright/test";
import app from "../app.json" with { type: "json" };

test("opens under the live security policy with nothing blocked", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));

  const response = await page.goto("./");
  expect(response?.headers()).toMatchObject({
    "content-security-policy": expect.stringContaining("frame-ancestors 'none'"),
    "referrer-policy": "no-referrer",
    "x-content-type-options": "nosniff",
    "permissions-policy": "camera=(), microphone=(), geolocation=()",
  });

  await expect(page).toHaveTitle(app.name);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(`${app.name}.`);
  expect(errors).toEqual([]);
});
