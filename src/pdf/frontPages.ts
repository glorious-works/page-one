import type { TitlePage } from "../fountain/front";
import { COLUMN, INCH, PAGE, ROWS, type Page, type PlacedLine } from "./paginate";
import { glyphsOf, plainGlyphs, widthOf, wrap, type TextLine } from "./text";

/** The title page, or nothing when there is neither a title nor an author to put on it. */
export function titlePage({ title, author, credit }: Pick<TitlePage, "title" | "author" | "credit">): Page[] {
  if (!title.trim() && !author.trim()) return [];
  const lines: PlacedLine[] = [];
  let row = 18;
  const centre = (text: string, bold: boolean) => {
    for (const glyphs of wrap(glyphsOf([{ text: text.trim(), bold }]), 50)) {
      if (row >= ROWS) return;
      lines.push({ kind: "title", row: row++, x: (PAGE.width - widthOf(glyphs) * COLUMN) / 2, glyphs });
    }
    row++;
  };
  if (title.trim()) centre(title, true);
  if (author.trim()) {
    row++;
    centre(credit || "by", false);
    centre(author, false);
  }
  return [{ lines }];
}

export interface Table {
  title: string;
  headings: [string, string, string];
  rows: readonly { name: string; about: string; by: string }[];
}

/** Three columns between the margins, with two characters between them. */
const COLUMNS = [
  { at: 0, columns: 18 },
  { at: 20, columns: 22 },
  { at: 44, columns: 18 },
];

/**
 * The cast and the locations, as tables. Everything is in a table once anything in it is filled in.
 * A table starts under the one before if all of it fits there, so a short script saves a page.
 */
export function tablePages(tables: readonly Table[]): Page[] {
  const pages: Page[] = [];
  let page!: Page;
  let row = 0;
  const heightOf = (cells: TextLine[][]) => Math.max(...cells.map((lines) => lines.length)) + 1;
  const put = (cells: TextLine[][]) => {
    cells.forEach((lines, i) =>
      lines.forEach((glyphs, n) => {
        if (glyphs.length) page.lines.push({ kind: "list", row: row + n, x: INCH + COLUMNS[i]!.at * COLUMN, glyphs });
      }),
    );
    row += heightOf(cells) - 1;
    // The rule is drawn in the blank line under each row.
    page.rules!.push(row);
    row += 1;
  };
  for (const { title, headings, rows } of tables) {
    if (!rows.some(({ about, by }) => about.trim() || by.trim())) continue;
    const all = rows.map(({ name, about, by }) =>
      [name, about, by].map((text, i) => wrap(plainGlyphs(text), COLUMNS[i]!.columns)),
    );
    const start = (at = 0) => {
      if (!at) pages.push((page = { lines: [], rules: [] }));
      const glyphs = glyphsOf([{ text: title.toUpperCase(), bold: true }]);
      page.lines.push({ kind: "list", row: at, x: (PAGE.width - widthOf(glyphs) * COLUMN) / 2, glyphs });
      row = at + 3;
      put(headings.map((text) => [glyphsOf([{ text, bold: true }])]));
    };
    const under = row + 2;
    const fitsUnder = under + 5 + all.reduce((sum, cells) => sum + heightOf(cells), 0) <= ROWS;
    start(pages.length && fitsUnder ? under : 0);
    const top = 5;
    for (let cells of all) {
      if (row + heightOf(cells) > ROWS && row > top) start();
      // Described at such length that it fills a page and carries on over it.
      while (row + heightOf(cells) > ROWS) {
        const fits = ROWS - row - 1;
        put(cells.map((lines) => lines.slice(0, fits)));
        cells = cells.map((lines) => lines.slice(fits));
        start();
      }
      put(cells);
    }
  }
  return pages;
}
