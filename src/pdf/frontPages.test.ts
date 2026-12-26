import { expect, test } from "vitest";
import { castPages, titlePage } from "./frontPages";
import { ROWS, type Page } from "./paginate";
import { textOf } from "./text";

const words = (page: Page) => page.lines.map((line) => textOf(line.glyphs));

test("a title page has the title and the author", () => {
  expect(words(titlePage({ title: "The Shed", author: "A Writer", credit: "" })[0]!)).toEqual(["The Shed", "by", "A Writer"]);
  expect(words(titlePage({ title: "The Shed", author: "", credit: "" })[0]!)).toEqual(["The Shed"]);
  expect(titlePage({ title: "", author: " ", credit: "" })).toEqual([]);
});

test("the cast table is left out until something is filled in", () => {
  expect(castPages([{ name: "BO", who: "", playedBy: "" }])).toEqual([]);
  const [page] = castPages([
    { name: "BO", who: "A tired inventor with a secret", playedBy: "" },
    { name: "MO", who: "", playedBy: "A Friend" },
  ]);
  expect(words(page!)).toEqual([
    "CAST", "Character", "Who are they?", "Played by",
    "BO", "A tired inventor with", "a secret",
    "MO", "A Friend",
  ]);
  expect(page!.rules!.length).toBe(3);
});

test("a long cast carries on over the page without losing anyone", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ name: `PERSON ${i}`, who: `${"word ".repeat(i === 7 ? 400 : 6)}end`, playedBy: "" }));
  const pages = castPages(rows);
  for (const page of pages) for (const line of page.lines) expect(line.row).toBeLessThan(ROWS);
  const all = pages.flatMap(words);
  expect(rows.filter(({ name }) => !all.includes(name))).toEqual([]);
  expect(all.join(" ").match(/word/g)!.length).toBe(39 * 6 + 400);
  expect(all.join(" ").match(/end/g)!.length).toBe(40);
});
