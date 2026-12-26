import type { Run } from "../fountain/inline";

/** One character as a reader sees it, such as a family emoji, with how it's styled. */
export interface Glyph {
  text: string;
  /** How many of the page's fixed-width columns it takes. */
  columns: number;
  bold: boolean;
  italic: boolean;
  underline: boolean;
}

export type TextLine = Glyph[];

const segments = new Intl.Segmenter("en-GB", { granularity: "grapheme" });

/** Pictures and wide alphabets take two columns, as they do in any fixed-width font. */
const WIDE =
  /^(?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}])/u;
/** Characters that Unicode counts as pictures but every font draws as ordinary letters. */
const NARROW = /^[©®™]$/u;

export function glyphsOf(runs: readonly Run[]): Glyph[] {
  const glyphs: Glyph[] = [];
  for (const { text, bold = false, italic = false, underline = false } of runs) {
    for (const { segment } of segments.segment(text.normalize("NFC").replace(/\t/g, "    "))) {
      const columns = WIDE.test(segment) && !NARROW.test(segment) ? 2 : 1;
      glyphs.push({ text: segment, columns, bold, italic, underline });
    }
  }
  return glyphs;
}

export const plainGlyphs = (text: string) => glyphsOf([{ text }]);
export const widthOf = (line: readonly Glyph[]) => line.reduce((sum, glyph) => sum + glyph.columns, 0);
export const textOf = (line: readonly Glyph[]) => line.map((glyph) => glyph.text).join("");

const isSpace = (glyph: Glyph | undefined) => !!glyph && /^\s$/.test(glyph.text);
const isDash = (glyph: Glyph | undefined) => !!glyph && /^[-–—]$/.test(glyph.text);

function trim(line: readonly Glyph[]): Glyph[] {
  let start = 0;
  let end = line.length;
  while (start < end && isSpace(line[start])) start++;
  while (end > start && isSpace(line[end - 1])) end--;
  return line.slice(start, end);
}

/**
 * Breaks text into lines, between words, or inside a word only when it's too long for a line.
 * `next` is where the text after each line starts, so it can be cut there without losing any.
 */
export function wrapWithEnds(glyphs: readonly Glyph[], columns: number): { line: TextLine; next: number }[] {
  const lines: { line: TextLine; next: number }[] = [];
  const skipSpaces = (i: number) => {
    while (isSpace(glyphs[i])) i++;
    return i;
  };
  let last = glyphs.length;
  while (last > 0 && isSpace(glyphs[last - 1])) last--;
  let start = skipSpaces(0);
  for (;;) {
    let fits = start;
    for (let width = 0; fits < last && width + glyphs[fits]!.columns <= columns; fits++) width += glyphs[fits]!.columns;
    if (fits >= last) break;
    let end = fits;
    while (end > start && !isSpace(glyphs[end]) && !isDash(glyphs[end - 1])) end--;
    // Not at a dash that starts the line: that would leave it on its own.
    if (/^[-–—\s]*$/.test(textOf(glyphs.slice(start, end)))) end = fits;
    const next = skipSpaces(end);
    lines.push({ line: trim(glyphs.slice(start, end)), next });
    start = next;
  }
  lines.push({ line: glyphs.slice(start, last), next: glyphs.length });
  return lines;
}

export const wrap = (glyphs: readonly Glyph[], columns: number): TextLine[] =>
  wrapWithEnds(glyphs, columns).map(({ line }) => line);

/** Cuts text after each sentence, keeping closing quotes and brackets with it. */
export function sentencesOf(glyphs: readonly Glyph[]): Glyph[][] {
  const sentences: Glyph[][] = [];
  let start = 0;
  for (let i = 0; i < glyphs.length; i++) {
    if (!/^[.!?…]$/.test(glyphs[i]!.text)) continue;
    let end = i + 1;
    while (end < glyphs.length && /^[.!?…"'”’)\]]$/.test(glyphs[end]!.text)) end++;
    if (end < glyphs.length && !isSpace(glyphs[end])) continue;
    const upToHere = textOf(glyphs.slice(start, end));
    if (/(?:^|\s)(?:Mr|Mrs|Ms|Dr|St|Prof)\.$/i.test(upToHere)) continue;
    // Trailing off isn't the end of a sentence unless a new one starts.
    const following = glyphs.slice(end).find((glyph) => !isSpace(glyph));
    if (/(?:…|\.\.)$/.test(upToHere) && following && /^\p{Ll}/u.test(following.text)) continue;
    // Emoji and music notes after a sentence belong to the one before, not the one after.
    let next = end;
    while (next < glyphs.length && !/^[\p{L}\p{N}"'“‘(¿¡]/u.test(glyphs[next]!.text)) {
      if (!isSpace(glyphs[next])) end = next + 1;
      next++;
    }
    sentences.push(glyphs.slice(start, end));
    start = end;
    i = end - 1;
  }
  if (trim(glyphs.slice(start)).length) sentences.push(glyphs.slice(start));
  return sentences;
}
