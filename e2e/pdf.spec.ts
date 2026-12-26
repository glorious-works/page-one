import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFDict, PDFDocument, PDFName } from "pdf-lib";
import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { button, editor, sample, startScript, watch, writeFile, fakeFileWindows } from "./helpers";

interface Item {
  text: string;
  /** Inches from the left and top edges of the page. */
  left: number;
  top: number;
}

async function read(bytes: Uint8Array) {
  const pdf = await getDocument({ data: new Uint8Array(bytes), verbosity: 0 }).promise;
  const pages = [];
  for (let n = 1; n <= pdf.numPages; n++) {
    const page = await pdf.getPage(n);
    const [, , width, height] = page.view as [number, number, number, number];
    const { items } = await page.getTextContent();
    const { fnArray } = await page.getOperatorList();
    pages.push({
      width,
      height,
      pictures: fnArray.filter((fn) => fn === OPS.paintImageXObject).length,
      items: items.flatMap((item): Item[] =>
        "str" in item && item.str.trim()
          ? [{ text: item.str, left: item.transform[4] / 72, top: (height - item.transform[5]) / 72 }]
          : [],
      ),
    });
  }
  const { info } = await pdf.getMetadata();
  const file = await PDFDocument.load(bytes);
  const fonts = new Set<string>();
  for (const [, object] of file.context.enumerateIndirectObjects()) {
    const name = object instanceof PDFDict && object.get(PDFName.of("BaseFont"));
    if (name) fonts.add(String(name).replace(/-\d+$/, ""));
  }
  return { pages, info: info as Record<string, string>, fonts: [...fonts].sort() };
}

async function makePdf(page: Page) {
  const downloading = page.waitForEvent("download");
  await button(page, "Make a PDF").click();
  const download = await downloading;
  const bytes = await readFile(await download.path());
  return { name: download.suggestedFilename(), size: bytes.length, ...(await read(bytes)) };
}

async function open(page: Page, text: string) {
  await fakeFileWindows(page);
  await page.goto("./");
  await writeFile(page, "script.fountain", text);
  await button(page, "Open a script").click();
  await expect(editor(page)).toBeVisible();
}

test("the sample comes out as a real screenplay", async ({ page }) => {
  const problems = watch(page);
  await open(page, sample);
  const pdf = await makePdf(page);
  expect(pdf.name).toBe("The Last Biscuit.pdf");
  expect(pdf.info).toMatchObject({ Title: "The Last Biscuit", Language: "en-GB" });
  expect(pdf.size).toBeLessThan(150_000);
  expect(pdf.fonts).toEqual(["/CourierPrime-Bold", "/CourierPrime-Regular"]);

  const [title, script, ...others] = pdf.pages;
  expect(others.length).toBe(1);
  expect(title!.items[0]!.text).toBe("The Last Biscuit");
  expect([script!.width, script!.height].map(Math.round)).toEqual([595, 842]);

  const find = (text: string) => script!.items.find((item) => item.text === text)!;
  expect(find("INT.KITCHEN.DAY").left).toBeCloseTo(1.5, 1);
  expect(find("ROBOT 1").left).toBeCloseTo(3.7, 1);
  expect(find("(gasping)").left).toBeCloseTo(3.1, 1);
  expect(find("EXCUSE ME!").left).toBeCloseTo(2.5, 1);
  // The emoji and the music notes are pictures, because the font has neither.
  expect(script!.pictures + others[0]!.pictures).toBe((sample.match(/♪|\p{Extended_Pictographic}/gu) ?? []).length);
  // The second page of script is the first with a number.
  expect(script!.items.some(({ top }) => top < 0.9)).toBe(false);
  expect(others[0]!.items.filter(({ top }) => top < 0.9).map(({ text }) => text)).toEqual(["2."]);

  await expect(page.getByText("The end", { exact: true })).toBeVisible();
  await expect(page.getByRole("status")).toContainText("“The Last Biscuit.pdf” is in your downloads.");
  await editor(page).press("End");
  await expect(page.getByText("The end", { exact: true })).toBeHidden();
  expect(problems).toEqual([]);
});

test("quotes, dashes, accents, styles and other alphabets all print", async ({ page }) => {
  const problems = watch(page);
  await open(page, "“Zoë’s café” – it’s **bold**, *leaning* and _under_… 你好 Привет ✓ → 👩‍🚀 £5");
  const { pages, fonts } = await makePdf(page);
  expect(pages.length).toBe(1);
  const text = pages[0]!.items.map((item) => item.text).join("").replace(/\s+/g, "");
  expect(text).toContain("“Zoë’scafé”–it’sbold,leaningandunder…");
  expect(text).toContain("£5");
  expect(fonts).toEqual(["/CourierPrime-Bold", "/CourierPrime-Italic", "/CourierPrime-Regular"]);
  // 2 in Chinese, 6 in Russian, a tick, an arrow and an astronaut.
  expect(pages[0]!.pictures).toBe(11);
  expect(problems).toEqual([]);
});

test("nothing to print says so", async ({ page }) => {
  await startScript(page);
  await button(page, "Make a PDF").click();
  await expect(page.getByRole("status")).toHaveText("There’s nothing to print yet.");
});

test("a long speech carries on over the page", async ({ page }) => {
  const speech = Array.from({ length: 90 }, (_, i) => `This is sentence number ${i}.`).join(" ");
  await open(page, `INT. SHED - DAY\n\nBO\n${speech}\n\nINT. GARDEN - DAY\n\nQuiet.\n`);
  const { pages } = await makePdf(page);
  const words = pages.map(({ items }) => items.map((item) => item.text));
  expect(words.length).toBe(2);
  expect(words[0]!.at(-1)).toBe("(MORE)");
  expect(words[1]!.slice(0, 2)).toContain("BO (CONT’D)");
  const all = words.flat().join(" ");
  expect(Array.from({ length: 90 }, (_, i) => i).filter((i) => !all.includes(`number ${i}.`) && !all.includes(` ${i}.`))).toEqual([]);
});
