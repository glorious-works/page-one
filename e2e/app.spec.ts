import { expect, test } from "@playwright/test";
import { button, editor } from "./helpers";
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

test.describe("live counts", () => {
  // Serve the real build and policy at the live address, without contacting either site.
  test.use({ serviceWorkers: "block" });

  test("only fixed events leave the app, even with a title, a script link and a blocked counter", async ({
    page,
    baseURL,
  }) => {
    const home = `https://glorious.works/${app.slug}/`;
    const endpoint = "https://gloriousworks.goatcounter.com/count?e=1&ns=1&p=";
    const events: string[] = [];
    const errors: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    await page.context().addCookies([
      { url: endpoint, name: "test", value: "omit", secure: true, sameSite: "None" },
    ]);
    await page.route("**/*", async (route) => {
      const request = route.request();
      if (request.url().startsWith(home)) {
        const response = await route.fetch({ url: request.url().replace(home, baseURL!) });
        return route.fulfill({ response });
      }
      expect(request.method()).toBe("GET");
      expect(request.postData()).toBeNull();
      const headers = await request.allHeaders();
      expect(headers.cookie).toBeUndefined();
      expect(headers.referer).toBeUndefined();
      events.push(request.url());
      await route.abort("blockedbyclient");
    });

    await page.goto(home + "?private");
    await button(page, "New script").click();
    await button(page, "Make a PDF").click();
    await expect(page.getByText("There’s nothing to print yet.")).toBeVisible();
    const open = endpoint + app.slug + "-open";
    const writing = endpoint + app.slug + "-writing";
    const pdf = endpoint + app.slug + "-pdf";
    await expect.poll(() => events).toEqual([open]);

    await page.getByLabel("Title", { exact: true }).fill("The Secret Hatch");
    await expect.poll(() => events).toEqual([open, writing]);
    await editor(page).click();
    await page.keyboard.type("A tiny door opens.");
    await expect(page.getByText("Saved on this computer")).toBeVisible();
    const download = page.waitForEvent("download");
    await button(page, "Make a PDF").click();
    expect((await download).suggestedFilename()).toBe("The Secret Hatch.pdf");
    await expect.poll(() => events).toEqual([open, writing, pdf]);

    await button(page, "My scripts").click();
    await button(page, /^The Secret Hatch/).click();
    await editor(page).click();
    await page.keyboard.press("ArrowLeft");
    expect(events).toEqual([open, writing, pdf]);
    await page.keyboard.type("!");
    await expect.poll(() => events).toEqual([open, writing, pdf, writing]);
    await expect(page.getByText("Saved on this computer")).toBeVisible();

    await page.reload();
    await expect(editor(page)).toBeVisible();
    await expect.poll(() => events).toEqual([open, writing, pdf, writing, open]);
    await page.context().setOffline(true);
    await editor(page).click();
    await page.keyboard.type("Knock.");
    await page.context().setOffline(false);
    await page.keyboard.type("Again.");
    const second = page.waitForEvent("download");
    await page.keyboard.press("Control+p");
    await second;
    await expect.poll(() => events).toEqual([open, writing, pdf, writing, open, pdf]);
    expect(errors).toEqual([]);
  });
});
