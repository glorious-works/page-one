import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { elementsOf } from "../fountain/elements";
import { parse } from "../fountain/parse";
import { COLUMN, PAGE, paginate, ROWS, type Page, type PlacedLine } from "./paginate";
import { textOf, widthOf } from "./text";

const sample = readFileSync(new URL("../fixtures/the-last-biscuit.fountain", import.meta.url), "utf8");
const pagesOf = (text: string) => paginate(elementsOf(parse(text)));
const rowsOf = (page: Page) => {
  const rows = Array.from({ length: Math.max(...page.lines.map((l) => l.row)) + 1 }, () => "");
  for (const line of page.lines) if (line.kind !== "number") rows[line.row] += textOf(line.glyphs);
  return rows;
};
const last = (page: Page) => page.lines.filter((l) => l.kind !== "number").toSorted((a, b) => a.row - b.row).at(-1)!;
const filler = (lines: number) => Array.from({ length: Math.ceil(lines / 2) }, (_, i) => `Line ${i}.`).join("\n\n");

test("the sample fits on one page, laid out like a screenplay", () => {
  const [page, ...others] = pagesOf(sample);
  expect(others.length).toBe(1);
  const find = (text: string) => page!.lines.find((line) => textOf(line.glyphs) === text)!;
  expect(find("INT.KITCHEN.DAY").x).toBe(108);
  expect(find("(gasping)").x).toBeCloseTo(223.2);
  expect(find("EXCUSE ME!").x).toBe(180);
  expect(find("ROBOT 1").x).toBeCloseTo(266.4);
  expect(find("ROBOT 1 (CONT’D)")).toBeUndefined();
  const cut = find("CUT TO:");
  expect(cut.x + 7 * COLUMN).toBeCloseTo(PAGE.width - 72);
  expect(page!.lines.filter((l) => l.kind === "number").map((l) => textOf(l.glyphs)).slice(0, 2)).toEqual(["1", "1"]);
});

test("two speeches at once start on the same line", () => {
  const { lines } = pagesOf("BO\nHi there.\n\nMO ^\nHello.")[0]!;
  expect(lines.map((l) => [textOf(l.glyphs), l.row])).toEqual([["BO", 0], ["Hi there.", 1], ["MO", 0], ["Hello.", 1]]);
  expect(new Set(lines.map((l) => l.x)).size).toBe(4);
});

test("notes and comments are left out, and don't leave a hole", () => {
  expect(rowsOf(pagesOf("One.\n\n[[hidden]]\n\n/* gone\n\ntoo */\n\nTwo.")[0]!)).toEqual(["One.", "", "Two."]);
});

test("a new page starts where she put one, and pages after the first are numbered", () => {
  const pages = pagesOf("One.\n\n===\n\n===\n\nTwo.");
  expect(pages.map((p) => [p.number, rowsOf(p)])).toEqual([[undefined, ["One."]], [2, ["Two."]]]);
});

test("CONT'D is printed when it's worked out, and once when the file already has it", () => {
  const names = (text: string) =>
    pagesOf(text)[0]!.lines.filter((l) => l.kind === "character").map((l) => textOf(l.glyphs));
  expect(names("BO\nHi.\n\nBo sits.\n\nBO (V.O.)\nBye.")).toEqual(["BO", "BO (V.O.) (CONT’D)"]);
  expect(names("BO\nHi.\n\nBo sits.\n\nBO (CONT'D)\nBye.")).toEqual(["BO", "BO (CONT’D)"]);
});

describe("page breaks", () => {
  test("a heading goes over the page with what follows it", () => {
    const pages = pagesOf(`${filler(ROWS - 3)}\n\nINT. SHED\n\nDark.`);
    expect(pages.length).toBe(2);
    expect(rowsOf(pages[1]!)).toEqual(["INT. SHED", "", "Dark."]);
  });

  test("a speech splits between sentences, with (MORE) and the name again", () => {
    const speech = "This is a sentence that takes up some room. ".repeat(12).trim();
    const pages = pagesOf(`${filler(ROWS - 12)}\n\nBO (V.O.)\n${speech}`);
    const [first, second] = pages.map(rowsOf);
    expect(first!.at(-1)).toBe("(MORE)");
    expect(first!.at(-2)).toMatch(/\.$/);
    expect(second![0]).toBe("BO (V.O.) (CONT’D)");
    expect(second![1]).toMatch(/^This/);
  });

  test("a speech that can't be split nicely moves whole", () => {
    const pages = pagesOf(`${filler(ROWS - 5)}\n\nBO\n${"words and ".repeat(16)}`);
    expect(last(pages[0]!).kind).toBe("action");
    expect(rowsOf(pages[1]!)[0]).toBe("BO");
  });
});

/** A random but repeatable script, written the way children write: long, loud and unpunctuated. */
function randomScript(seed: number): string {
  let state = seed;
  const random = (n: number) => (state = (state * 48271) % 2147483647) % n;
  const pick = <T>(from: readonly T[]) => from[random(from.length)]!;
  const words = ["the", "cat", "suddenly", "NO!!!", "biscuit", "what?", "ran.", "and", "🤔", "♪ la ♪", "“help”", "A".repeat(70), "Mr.", "wait…", "– no –", "*really*"];
  const text = (n: number) => Array.from({ length: 1 + random(n) }, () => pick(words)).join(" ");
  const name = () => pick(["BO", "MO", "ROBOT 1", "THE EXTREMELY LONG NAMED QUEEN OF ALL THE BISCUITS"]);
  const speech = (mark = "") =>
    `${name()}${mark}\n${random(3) ? "" : "(crossly)\n"}said ${text(pick([5, 20, 60, 400]))}${random(4) ? "" : `\n(then)\nsaid ${text(30)}`}`;
  const pieces = Array.from({ length: 60 }, () => {
    switch (random(9)) {
      case 0: return `INT. ${text(3)} - DAY`;
      case 1: return `INT. PLACE\n\nEXT. OTHER PLACE - NIGHT`;
      case 2: return `${speech()}\n\n${speech(" ^")}`;
      case 3: return "CUT TO:";
      case 4: return `then ${text(150)}`;
      case 5: return random(4) ? `> then ${text(4)} <` : "===";
      default: return random(2) ? speech() : `then ${text(20)}`;
    }
  });
  return pieces.join("\n\n");
}

test.each(Array.from({ length: 60 }, (_, i) => i + 1))("no page is broken in random script %i", (seed) => {
  const text = randomScript(seed);
  const elements = elementsOf(parse(text));
  const pages = paginate(elements);
  const right: Record<string, number> = { dialogue: 35, direction: 25, character: 38, more: 38 };
  pages.forEach((page, i) => {
    for (const line of page.lines) {
      expect(line.row).toBeLessThan(ROWS);
      expect(line.x + widthOf(line.glyphs) * COLUMN).toBeLessThan(PAGE.width - 20);
      expect(widthOf(line.glyphs)).toBeLessThanOrEqual(right[line.kind] ?? 57);
    }
    const cells = page.lines.map((l) => `${l.row} ${l.x}`);
    expect(new Set(cells).size, "nothing is printed on top of anything else").toBe(cells.length);
    if (i < pages.length - 1 && !page.cut) {
      expect(["scene", "character", "direction"], rowsOf(page).slice(-6).join("|") + " >> " + rowsOf(pages[i + 1]!).slice(0, 8).join("|")).not.toContain(last(page).kind);
    }
    const bodies = page.lines.filter((l) => l.kind === "more");
    for (const more of bodies) {
      expect(more).toBe(last(page));
      const next = pages[i + 1]!.lines;
      expect(next[0]).toMatchObject({ kind: "character", row: 0 });
      expect(next.map((l) => textOf(l.glyphs)).slice(0, 3).join(" ")).toContain("(CONT’D)");
    }
  });

  // Every word is printed, once, in order.
  const spoken = (kinds: PlacedLine["kind"][]) =>
    pages.flatMap((p) => p.lines.filter((l) => kinds.includes(l.kind))).map((l) => textOf(l.glyphs)).join("").replace(/\s/g, "");
  const written = (pick: (e: (typeof elements)[number]) => string[]) => elements.flatMap(pick).join("").replace(/\s/g, "");
  expect(spoken(["action"])).toBe(
    written((e) => (e.kind === "action" ? e.lines.map((runs) => runs.map((r) => r.text).join("")) : [])),
  );
  expect(spoken(["dialogue", "direction"])).toBe(
    written((e) => {
      const speeches = e.kind === "speech" ? [e.speech] : e.kind === "together" ? [e.left, e.right] : [];
      return speeches.flatMap((s) => s.parts.flatMap((part) => part.words.map((r) => r.text)));
    }),
  );
});
