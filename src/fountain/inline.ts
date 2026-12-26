export type Range = readonly [from: number, to: number];

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

/** Where emphasis applies in a line, and which of its characters are only marks. */
export interface Emphasis {
  from: number;
  to: number;
  style: "bold" | "italic" | "bold-italic" | "underline";
  marks: Range[];
}

const STYLES = { "*": "italic", "**": "bold", "***": "bold-italic", _: "underline" } as const;
type Token = keyof typeof STYLES;

const isWord = (char: string | undefined) => !!char && /[\p{L}\p{N}]/u.test(char);
const isSpace = (char: string | undefined) => !char || /\s/.test(char);

/**
 * Finds `*italic*`, `**bold**`, `***both***` and `_underline_`. A mark only counts when it
 * hugs the words and has a partner, so `5 * 3` and `snake_case` are left as typed.
 */
export function findEmphasis(text: string): Emphasis[] {
  const found: Emphasis[] = [];
  const open: { token: Token; at: number }[] = [];
  for (const match of text.matchAll(/\*+|_+/g)) {
    const token = match[0];
    const at = match.index;
    if (!(token in STYLES) || text[at - 1] === "\\") continue;
    const before = text[at - 1];
    const after = text[at + token.length];
    const partner = open.findLastIndex((o) => o.token === token);
    if (partner >= 0 && !isSpace(before) && !isWord(after)) {
      const start = open[partner]!.at;
      open.length = partner;
      if (start + token.length === at) continue;
      found.push({
        from: start,
        to: at + token.length,
        style: STYLES[token as Token],
        marks: [
          [start, start + token.length],
          [at, at + token.length],
        ],
      });
    } else if (!isSpace(after) && !isWord(before)) {
      open.push({ token: token as Token, at });
    }
  }
  return found.sort((a, b) => a.from - b.from);
}

/** The words of a line with their emphasis, leaving out the marks and anything in `hidden`. */
export function styledRuns(text: string, hidden: readonly Range[] = []): Run[] {
  const skip = new Uint8Array(text.length);
  for (const [from, to] of hidden) skip.fill(1, from, to);
  let shown = "";
  for (let i = 0; i < text.length; i++) if (!skip[i]) shown += text[i];

  const style = new Uint8Array(shown.length);
  const mark = new Uint8Array(shown.length);
  for (const { from, to, style: name, marks } of findEmphasis(shown)) {
    const bits = { bold: 1, italic: 2, "bold-italic": 3, underline: 4 }[name];
    for (let i = from; i < to; i++) style[i]! |= bits;
    for (const [a, b] of marks) mark.fill(1, a, b);
  }
  for (const { index } of shown.matchAll(/\\(?=[*_])/g)) mark[index] = 1;

  const runs: Run[] = [];
  let last = -1;
  for (let i = 0; i < shown.length; i++) {
    if (mark[i]) continue;
    const bits = style[i]!;
    if (bits === last) runs.at(-1)!.text += shown[i];
    else {
      runs.push({
        text: shown[i]!,
        ...(bits & 1 && { bold: true }),
        ...(bits & 2 && { italic: true }),
        ...(bits & 4 && { underline: true }),
      });
      last = bits;
    }
  }
  return runs;
}

export const plain = (runs: readonly Run[]) => runs.map((run) => run.text).join("");
