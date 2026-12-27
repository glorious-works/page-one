import { expect, test } from "vitest";
import { tablePages, titlePage, type Table } from "./frontPages";
import { ROWS, type Page } from "./paginate";
import { textOf } from "./text";

const cast = (rows: Table["rows"]): Table => ({ title: "Cast", headings: ["Character", "Who are they?", "Played by"], rows });
const castPages = (rows: Table["rows"]) => tablePages([cast(rows)]);
const words = (page: Page) => page.lines.map((line) => textOf(line.glyphs));

test("a title page has the title and the author", () => {
  expect(words(titlePage({ title: "The Shed", author: "A Writer", credit: "" })[0]!)).toEqual(["The Shed", "by", "A Writer"]);
  expect(words(titlePage({ title: "The Shed", author: "", credit: "" })[0]!)).toEqual(["The Shed"]);
  expect(titlePage({ title: "", author: " ", credit: "" })).toEqual([]);
});

test("the cast table is left out until something is filled in", () => {
  expect(castPages([{ name: "BO", about: "", by: "" }])).toEqual([]);
  const [page] = castPages([
    { name: "BO", about: "A tired inventor with a secret", by: "" },
    { name: "MO", about: "", by: "A Friend" },
  ]);
  expect(words(page!)).toEqual([
    "CAST", "Character", "Who are they?", "Played by",
    "BO", "A tired inventor with", "a secret",
    "MO", "A Friend",
  ]);
  expect(page!.rules!.length).toBe(3);
});

test("a long cast carries on over the page without losing anyone", () => {
  const rows = Array.from({ length: 40 }, (_, i) => ({ name: `PERSON ${i}`, about: `${"word ".repeat(i === 7 ? 400 : 6)}end`, by: "" }));
  const pages = castPages(rows);
  for (const page of pages) for (const line of page.lines) expect(line.row).toBeLessThan(ROWS);
  const all = pages.flatMap(words);
  expect(rows.filter(({ name }) => !all.includes(name))).toEqual([]);
  expect(all.join(" ").match(/word/g)!.length).toBe(39 * 6 + 400);
  expect(all.join(" ").match(/end/g)!.length).toBe(40);
});

test("locations go under a short cast, and on a page of their own after a long one", () => {
  const places: Table = {
    title: "Locations",
    headings: ["Location", "What’s it like?", "Filmed at"],
    rows: [{ name: "SHED", about: "Dusty", by: "Our shed" }],
  };
  const people = (count: number) => Array.from({ length: count }, (_, i) => ({ name: `P${i}`, about: "x", by: "" }));
  const together = tablePages([cast(people(3)), places]);
  expect(together.length).toBe(1);
  expect(words(together[0]!).slice(-7)).toEqual(["LOCATIONS", "Location", "What’s it like?", "Filmed at", "SHED", "Dusty", "Our shed"]);
  const rows = together[0]!.lines.map((line) => line.row);
  expect(rows).toEqual([...rows].sort((a, b) => a - b));
  const apart = tablePages([cast(people(24)), places]);
  expect(apart.map((page) => words(page)[0])).toEqual(["CAST", "LOCATIONS"]);
  expect(tablePages([cast([{ name: "BO", about: "", by: "" }]), places]).map((page) => words(page)[0])).toEqual(["LOCATIONS"]);
});
