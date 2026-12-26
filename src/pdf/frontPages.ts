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

export interface CastRow {
  name: string;
  who: string;
  playedBy: string;
}

/** Three columns between the margins, with two characters between them. */
const COLUMNS = [
  { at: 0, columns: 18 },
  { at: 20, columns: 22 },
  { at: 44, columns: 18 },
];
const HEADINGS = ["Character", "Who are they?", "Played by"];

/** The cast, as a table. Everyone is in it once anyone has something filled in. */
export function castPages(rows: readonly CastRow[]): Page[] {
  if (!rows.some((row) => row.who.trim() || row.playedBy.trim())) return [];
  const pages: Page[] = [];
  let page!: Page;
  let row = 0;
  const put = (cells: TextLine[][]) => {
    cells.forEach((lines, i) =>
      lines.forEach((glyphs, n) => {
        if (glyphs.length) page.lines.push({ kind: "cast", row: row + n, x: INCH + COLUMNS[i]!.at * COLUMN, glyphs });
      }),
    );
    row += Math.max(...cells.map((lines) => lines.length));
    // The rule is drawn in the blank line under each row.
    page.rules!.push(row);
    row += 1;
  };
  const start = () => {
    page = { lines: [], rules: [] };
    pages.push(page);
    row = 0;
    const title = glyphsOf([{ text: "CAST", bold: true }]);
    page.lines.push({ kind: "cast", row, x: (PAGE.width - widthOf(title) * COLUMN) / 2, glyphs: title });
    row = 3;
    put(HEADINGS.map((text) => [glyphsOf([{ text, bold: true }])]));
  };
  start();
  const top = row;
  for (const { name, who, playedBy } of rows) {
    let cells = [name, who, playedBy].map((text, i) => wrap(plainGlyphs(text), COLUMNS[i]!.columns));
    const height = () => Math.max(...cells.map((lines) => lines.length)) + 1;
    if (row + height() > ROWS && row > top) start();
    // Somebody described at such length that they fill a page and carry on over it.
    while (row + height() > ROWS) {
      const fits = ROWS - row - 1;
      put(cells.map((lines) => lines.slice(0, fits)));
      cells = cells.map((lines) => lines.slice(fits));
      start();
    }
    put(cells);
  }
  return pages;
}
