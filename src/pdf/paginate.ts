import type { Element, Speech } from "../fountain/elements";
import { glyphsOf, plainGlyphs, sentencesOf, widthOf, wrap, wrapWithEnds, type Glyph, type TextLine } from "./text";

/** Points, the unit PDFs are measured in: 72 to the inch. */
export const INCH = 72;
export const PAGE = { width: 595.28, height: 841.89 } as const;
export const FONT_SIZE = 12;
export const LINE = INCH / 6;
/** How wide each character is, at 10 to the inch. */
export const COLUMN = INCH / 10;
/** Lines that fit between an inch at the top and an inch at the bottom. */
export const ROWS = Math.floor((PAGE.height - 2 * INCH) / LINE);

export const RIGHT = PAGE.width - INCH;
const ACTION = { left: 1.5 * INCH, columns: 57 };
const DIALOGUE = { left: 2.5 * INCH, columns: 35 };
const DIRECTION = { left: 3.1 * INCH, columns: 25 };
const CHARACTER = { left: 3.7 * INCH, columns: 38 };
/** Two speeches at once: one starts where action does, the other halfway across. */
const PAIR_COLUMNS = 27;
const PAIR = [ACTION.left, ACTION.left + 30 * COLUMN] as const;
/** Taller than this, one speech follows the other: headings above it still need some room. */
const PAIR_ROWS = ROWS - 10;
/** A speech longer than this with no full stops in it may split between lines instead. */
const LONG_SPEECH = ROWS / 2;

export interface PlacedLine {
  /** Lines down from the top margin, starting at 0. */
  row: number;
  /** From the left edge of the page, in points. */
  x: number;
  glyphs: TextLine;
  kind:
    | "scene"
    | "action"
    | "character"
    | "direction"
    | "dialogue"
    | "more"
    | "transition"
    | "centred"
    | "number"
    | "title"
    | "cast";
}

export interface Page {
  lines: PlacedLine[];
  /** Printed at the top right. The first page of script has none. */
  number?: number;
  /** She ended this page herself, with `===`. */
  cut?: true;
  /** Rows with a line ruled across the page under them. */
  rules?: number[];
}

type Piece = Omit<PlacedLine, "row">;
interface Block {
  /** Lines relative to the block. Two with the same row sit side by side. */
  lines: PlacedLine[];
  height: number;
}

const at = (kind: PlacedLine["kind"], x: number, glyphs: TextLine): Piece => ({ kind, x, glyphs });

const stack = (pieces: Piece[]): Block => ({
  lines: pieces.map((piece, row) => ({ ...piece, row })),
  height: pieces.length,
});

/** `NAME (V.O.) (CONT'D)`, over more than one line if it has to be. */
function nameLines(speech: Speech, place: { left: number; columns: number }, continued = speech.continued): Piece[] {
  const name = continued ? `${speech.name} (CONT’D)` : speech.name;
  return wrap(plainGlyphs(name), place.columns).map((line) => at("character", place.left, line));
}

/**
 * Lays a script out on pages. Nothing here draws anything: it only says which characters go
 * where, so the rules can be tested without making a PDF.
 */
export function paginate(elements: readonly Element[]): Page[] {
  const pages: Page[] = [];
  let page: Page = { lines: [] };
  let row = 0;

  const newPage = () => {
    if (page.lines.length === 0) return;
    pages.push(page);
    page = { lines: [] };
    row = 0;
  };
  const place = (block: Block, gap: number) => {
    const top = row === 0 ? 0 : row + gap;
    for (const line of block.lines) page.lines.push({ ...line, row: top + line.row });
    row = top + block.height;
  };
  /** Lines left on this page after a gap. */
  const room = (gap: number) => ROWS - (row === 0 ? 0 : row + gap);
  /** Places lines that may carry on over the page, never leaving one on its own. */
  const flow = (pieces: Piece[], gap: number) => {
    let left = pieces;
    while (left.length > room(gap)) {
      const fits = Math.min(room(gap), left.length - 2);
      if (fits >= 2) {
        place(stack(left.slice(0, fits)), gap);
        left = left.slice(fits);
      }
      newPage();
    }
    place(stack(left), gap);
  };

  elements.forEach((element, i) => {
    switch (element.kind) {
      case "break":
        if (page.lines.length > 0) page.cut = true;
        newPage();
        break;

      case "scene": {
        // A heading stays with the start of whatever comes after it.
        if (room(2) < startHeight(elements, i)) newPage();
        const number = plainGlyphs(element.number);
        const width = widthOf(number) * COLUMN;
        const top = row === 0 ? 0 : row + 2;
        page.lines.push(
          { kind: "number", row: top, x: ACTION.left - 2 * COLUMN - width, glyphs: number },
          { kind: "number", row: top, x: Math.min(PAGE.width - 0.4 * INCH, RIGHT + 5 * COLUMN) - width, glyphs: number },
        );
        flow(wrap(glyphsOf(element.words), ACTION.columns).map((line) => at("scene", ACTION.left, line)), 2);
        break;
      }

      case "action": {
        const lines = element.lines.flatMap((words) => wrap(glyphsOf(words), ACTION.columns));
        flow(lines.map((line) => at("action", ACTION.left, line)), 1);
        break;
      }

      case "centred":
      case "transition": {
        const lines = wrap(glyphsOf(element.words), ACTION.columns).map((line) => {
          const width = widthOf(line) * COLUMN;
          const x = element.kind === "transition" ? RIGHT - width : (ACTION.left + RIGHT - width) / 2;
          return at(element.kind, x, line);
        });
        if (room(1) < lines.length) newPage();
        flow(lines, 1);
        break;
      }

      case "together": {
        const block = pairBlock(element.left, element.right);
        if (block.height > PAIR_ROWS) {
          placeSpeech(element.left);
          placeSpeech(element.right);
          break;
        }
        if (room(1) < block.height) newPage();
        place(block, 1);
        break;
      }

      case "speech":
        placeSpeech(element.speech);
        break;
    }
  });

  function placeSpeech(speech: Speech) {
    let parts = partsOf(speech);
    let name = nameLines(speech, CHARACTER);
    for (;;) {
      const whole = [...name, ...speechLines(parts)];
      if (whole.length <= room(1)) return place(stack(whole), 1);

      // The name, some of the speech and (MORE) have to fit in what's left of this page.
      const split = splitSpeech(parts, room(1) - name.length - 1, row === 0);
      if (split) {
        const more = at("more", CHARACTER.left, plainGlyphs("(MORE)"));
        place(stack([...name, ...speechLines(split.here), more]), 1);
        parts = split.later;
        name = nameLines(speech, CHARACTER, true);
      } else if (row === 0) {
        // No room under the name on a whole page: it's a name many lines long.
        return flow(whole, 1);
      }
      newPage();
    }
  }

  newPage();
  if (pages.length === 0) pages.push(page);
  pages.forEach((each, i) => {
    if (i > 0) each.number = i + 1;
  });
  return pages;
}

interface SpeechPart {
  kind: "direction" | "dialogue";
  glyphs: Glyph[];
}

function speechLines(parts: readonly SpeechPart[]): Piece[] {
  return parts.flatMap(({ kind, glyphs }) => {
    if (kind === "dialogue") return wrap(glyphs, DIALOGUE.columns).map((line) => at("dialogue", DIALOGUE.left, line));
    return wrap(glyphs, DIRECTION.columns).map((line) => at("direction", DIRECTION.left, line));
  });
}

const partsOf = (speech: Speech): SpeechPart[] =>
  speech.parts.map(({ kind, words }) => ({ kind, glyphs: glyphsOf(words) }));

interface Split {
  here: SpeechPart[];
  later: SpeechPart[];
}

/** Every way of splitting a speech in two where `cut` says one of its parts may be cut. */
const splitsAt = (parts: readonly SpeechPart[], cut: (part: SpeechPart) => Glyph[][]): Split[] =>
  parts.flatMap((part, i) => {
    const pieces = cut(part);
    return pieces.map((_, n) => ({
      here: [...parts.slice(0, i), { ...part, glyphs: pieces.slice(0, n + 1).flat() }],
      later: [
        ...(n + 1 < pieces.length ? [{ ...part, glyphs: pieces.slice(n + 1).flat() }] : []),
        ...parts.slice(i + 1),
      ],
    }));
  });

const printedLines = ({ kind, glyphs }: SpeechPart): Glyph[][] => {
  let start = 0;
  return wrapWithEnds(glyphs, (kind === "dialogue" ? DIALOGUE : DIRECTION).columns).map(({ next }) => {
    const line = glyphs.slice(start, next);
    start = next;
    return line;
  });
};

const spokenLines = (parts: readonly SpeechPart[]) =>
  speechLines(parts).filter((line) => line.kind === "dialogue").length;

/**
 * The good places to split a speech: between sentences, with at least two lines of it on each
 * side, and not after a direction, which is about what comes next. A long speech with no such
 * place, which is one long sentence, may split between any two lines.
 */
function goodSplits(parts: readonly SpeechPart[]): Split[] {
  const good = (cut: (part: SpeechPart) => Glyph[][]) =>
    splitsAt(parts, (part) => (part.kind === "dialogue" ? cut(part) : [])).filter(
      ({ here, later }) => spokenLines(here) >= 2 && spokenLines(later) >= 2,
    );
  const splits = good((part) => sentencesOf(part.glyphs));
  return splits.length === 0 && speechLines(parts).length > LONG_SPEECH ? good(printedLines) : splits;
}

/** Splits a speech as late as possible in `rows` lines, or not at all if it would be ugly. */
function splitSpeech(parts: readonly SpeechPart[], rows: number, isWholePage: boolean): Split | undefined {
  const fits = ({ here }: Split) => speechLines(here).length <= rows;
  // A page of its own is as much room as there will ever be, so there it splits anywhere.
  return goodSplits(parts).findLast(fits) ?? (isWholePage ? splitsAt(parts, printedLines).findLast(fits) : undefined);
}

function pairBlock(left: Speech, right: Speech): Block {
  const columns = [left, right].map((speech, side) => {
    const x = PAIR[side]!;
    const name = nameLines(speech, { left: x + 6 * COLUMN, columns: PAIR_COLUMNS - 6 });
    const rest = speech.parts.flatMap(({ kind, words }) => {
      const indent = kind === "direction" ? 3 : 0;
      return wrap(glyphsOf(words), PAIR_COLUMNS - 2 * indent).map((line) => at(kind, x + indent * COLUMN, line));
    });
    return stack([...name, ...rest]);
  });
  return {
    lines: columns.flatMap((column) => column.lines),
    height: Math.max(...columns.map((column) => column.height)),
  };
}

/** The fewest lines of this element that may stand at the bottom of a page. */
function startHeight(elements: readonly Element[], index: number): number {
  const element = elements[index];
  switch (element?.kind) {
    case "scene": {
      const own = wrap(glyphsOf(element.words), ACTION.columns).length;
      const next = elements[index + 1]?.kind;
      if (!next || next === "break") return own;
      return Math.min(ROWS, own + (next === "scene" ? 2 : 1) + startHeight(elements, index + 1));
    }
    case "action": {
      const count = element.lines.reduce((sum, words) => sum + wrap(glyphsOf(words), ACTION.columns).length, 0);
      // Two lines, or all of it when splitting would leave one line alone.
      return count <= 3 ? count : 2;
    }
    case "speech":
      return speechStart(element.speech);
    case "together": {
      const { height } = pairBlock(element.left, element.right);
      return height > PAIR_ROWS ? speechStart(element.left) : height;
    }
    case "centred":
    case "transition":
      return wrap(glyphsOf(element.words), ACTION.columns).length;
    default:
      return 0;
  }
}

function speechStart(speech: Speech): number {
  const name = nameLines(speech, CHARACTER).length;
  const parts = partsOf(speech);
  const [first] = goodSplits(parts);
  // With (MORE) under it.
  return Math.min(ROWS, name + (first ? speechLines(first.here).length + 1 : speechLines(parts).length));
}
