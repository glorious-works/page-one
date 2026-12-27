import { styledRuns, type Range, type Run } from "./inline";
import { LISTS } from "./lists";
import { capitals, looksLikeCue, readCue, type Cue } from "./names";

export type Kind =
  | "title"
  /** The cast and locations lists, which have pages of their own. */
  | "list"
  | "blank"
  | "scene"
  | "action"
  | "character"
  | "direction"
  | "dialogue"
  | "transition"
  | "centred"
  | "break"
  /** Only for people reading the file, never printed: comments, notes, sections, synopses. */
  | "aside";

export interface Line {
  /** Exactly as it is in the file. */
  text: string;
  /** Where the line starts in the file. */
  from: number;
  kind: Kind;
  /** Characters that only matter to the file, such as `^`, as offsets into `text`. */
  marks: Range[];
  /** Notes and comments inside the line, as offsets into `text`. */
  asides: Range[];
  /** On a scene heading: its number, from the file or counted. */
  number?: string;
  /** On a character line. */
  cue?: Cue;
  /** On a character line: the same character is carrying on after an action. */
  continues?: boolean;
  /** On every line of a speech spoken together with another: which side it goes on. */
  side?: "left" | "right";
  /** A sung line, marked with `~`. */
  sung?: boolean;
}

export interface Script {
  lines: Line[];
  /** The first line after the title page and lists. May be one past the end. */
  bodyLine: number;
}

/** Lets the editor say what a line is about to be, before its text can say so itself. */
export interface Assumption {
  line: number;
  kind: "action" | "character" | "dialogue";
}

const SPOKEN = new Set<Kind>(["character", "direction", "dialogue"]);
export const isSpoken = (kind: Kind) => SPOKEN.has(kind);

const TITLE_KEY =
  /^(?:title|credit|authors?|source|draft date|contact|copyright|revision)\s*:/i;
export const SCENE = /^(?:int\.?\s*\/\s*ext|ext\.?\s*\/\s*int|i\s*\/\s*e|int|ext|est)[.\s]/i;
const SCENE_NUMBER = /\s?#([\p{L}\p{N}.-]+)#\s*$/u;
const FORCED_ACTION = /^!(?=[^\s!?])/;
const HAS_WORDS = /[\p{L}\p{N}].*[\p{L}\p{N}]/u;

/** Notes and comments, wherever they are, as offsets into the whole text. */
export function findAsides(text: string): Range[] {
  const found: Range[] = [];
  // An opening mark with no partner is just something she typed, so it hides nothing. A note
  // also ends at a blank line, so that a stray `[[` can't swallow the rest of the script.
  for (const match of text.matchAll(/\/\*[^]*?\*\/|\[\[(?:(?!\n[ \t]*\n)[^])*?\]\]/g)) {
    found.push([match.index, match.index + match[0].length]);
  }
  return found;
}

const isForcedScene = (text: string) => /^\.[\p{L}\p{N}]/u.test(text);

/**
 * Reads Fountain text. The editor, the scene list and the PDF all go through here, so they can
 * never disagree about what a line is. Nothing is changed or thrown away: every line of the
 * text comes back with its kind, and joining them with newlines gives the same text.
 */
export function parse(text: string, assume?: Assumption): Script {
  const lines: Line[] = [];
  const asides = findAsides(text);
  let from = 0;
  let nextAside = 0;
  for (const lineText of text.split("\n")) {
    const to = from + lineText.length;
    while (nextAside < asides.length && asides[nextAside]![1] <= from) nextAside++;
    const inLine: Range[] = [];
    for (let i = nextAside; i < asides.length && asides[i]![0] < to; i++) {
      const [a, b] = asides[i]!;
      inLine.push([Math.max(a, from) - from, Math.min(b, to) - from]);
    }
    lines.push({ text: lineText, from, kind: "blank", marks: [], asides: inLine });
    from = to + 1;
  }

  const bodyLine = readFront(lines, asides, text);

  // What is left of each line once notes and comments are out. Null when nothing else is on
  // the line, which then counts for nothing: it neither joins nor separates what's around it.
  const contents = lines.map((line) => {
    let rest = line.text;
    for (const [a, b] of line.asides.toReversed()) rest = rest.slice(0, a) + rest.slice(b);
    return line.asides.length > 0 && rest.trim() === "" ? null : rest;
  });
  const isEmpty = (i: number) =>
    contents[i]!.trim() === "" && !(assume?.line === i && assume.kind !== "action");
  const followedByBlank = (i: number) => {
    do i++;
    while (i < lines.length && contents[i] === null);
    return i >= lines.length || isEmpty(i);
  };

  let above: Kind = "blank";
  for (let i = bodyLine; i < lines.length; i++) {
    const line = lines[i]!;
    const content = contents[i]!;
    if (content === null) {
      line.kind = "aside";
      continue;
    }
    line.kind = classify(i, content);
    // A heading can come straight after these, without a blank line.
    above = line.kind === "break" || line.kind === "aside" ? "blank" : line.kind;
    readDetails(line, content);
  }

  function classify(i: number, content: string): Kind {
    const words = content.trim();
    const assumed = assume?.line === i ? assume.kind : undefined;
    if (assumed === "character") return "character";
    if (isSpoken(above)) {
      if (words === "") return /^\s{2,}$/.test(content) || assumed ? "dialogue" : "blank";
      if (/^\(.*\)$/.test(words) || (assumed && words.startsWith("("))) return "direction";
      return "dialogue";
    }
    if (words === "") return "blank";
    if (/^={3,}$/.test(words)) return "break";
    if (/^(?:#{1,6}|=)\s+\S/.test(words)) return "aside";
    if (/^>.*<$/.test(words) && HAS_WORDS.test(words)) return "centred";
    if (/^>/.test(words) && HAS_WORDS.test(words)) return "transition";
    if (above !== "blank") return "action";
    if (assumed === "action" || FORCED_ACTION.test(words)) return "action";
    if (SCENE.test(words) || isForcedScene(words)) return "scene";
    if (followedByBlank(i)) {
      return /TO:$/.test(words) && words === capitals(words) ? "transition" : "action";
    }
    if (/^@\s*\p{L}/u.test(words) || looksLikeCue(words)) return "character";
    return "action";
  }

  numberScenes(lines);
  joinSpeeches(lines);
  return { lines, bodyLine };
}

/** Marks the title page and the lists, and says which line comes after them. */
function readFront(lines: Line[], asides: Range[], text: string): number {
  let i = 0;
  if (TITLE_KEY.test(lines[0]!.text)) {
    for (; i < lines.length && lines[i]!.text.trim() !== ""; i++) lines[i]!.kind = "title";
    if (i < lines.length) i++;
  }
  const wanted = new Set(LISTS);
  for (;;) {
    const start = lines[i]?.from;
    const comment = asides.find(([from]) => from === start);
    const list = comment && [...wanted].find(({ marker }) => marker.test(text.slice(...comment)));
    if (!list) return i;
    wanted.delete(list);
    let end = i;
    while (lines[end]!.from + lines[end]!.text.length < comment[1]) end++;
    if (text.slice(comment[1], lines[end]!.from + lines[end]!.text.length).trim() !== "") return i;
    for (; i <= end; i++) lines[i]!.kind = "list";
    if (i < lines.length && lines[i]!.text.trim() === "") i++;
  }
}

/** Fills in what a line's kind makes worth knowing: its marks, its name, whether it's sung. */
function readDetails(line: Line, content: string) {
  const { text, marks } = line;
  const lead = text.length - text.trimStart().length;
  const end = text.trimEnd().length;
  switch (line.kind) {
    case "scene": {
      if (isForcedScene(text.trim())) marks.push([lead, lead + 1]);
      const number = SCENE_NUMBER.exec(text);
      if (number) {
        line.number = number[1]!;
        marks.push([number.index, text.length]);
      }
      break;
    }
    case "action":
      if (FORCED_ACTION.test(text.trim())) marks.push([lead, lead + 1]);
      break;
    case "transition":
    case "centred":
      if (text[lead] === ">") marks.push([lead, /^\s*>\s*/.exec(text)![0].length]);
      if (line.kind === "centred") {
        // Classification ignored notes. Find the closing mark in the original line,
        // skipping any trailing notes (which can themselves contain angle brackets).
        let close = end;
        for (const [a, b] of line.asides.toReversed()) {
          if (b !== close) break;
          close = a;
          while (close > 0 && /\s/.test(text[close - 1])) close--;
        }
        const mark = /\s?<$/u.exec(text.slice(0, close));
        if (mark) marks.push([mark.index, close]);
      }
      break;
    case "character": {
      line.cue = readCue(content);
      if (text[lead] === "@") marks.push([lead, lead + 1]);
      // Only one space goes with the mark, so that a space she types before it is hers.
      const together = /\s?\^[\s^]*$/.exec(text);
      if (together) marks.push([together.index, text.length]);
      break;
    }
  }
  if (/^~\s*[^\s~]/.test(text.trim()) && (line.kind === "action" || line.kind === "dialogue")) {
    line.sung = true;
    marks.push([lead, lead + 1]);
  }
}

/** Numbers every scene, carrying on from any number already in the file. */
function numberScenes(lines: Line[]) {
  let count = 0;
  for (const line of lines) {
    if (line.kind !== "scene") continue;
    if (line.number === undefined) line.number = String(++count);
    else count = Number.parseInt(line.number, 10) || count + 1;
  }
}

/** Works out who is carrying on speaking, and which speeches are spoken together. */
function joinSpeeches(lines: Line[]) {
  let lastSpeaker: string | undefined;
  let actionSince = false;
  // The lines of the speech directly before this one, with nothing between them.
  let previous: Line[] | undefined;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!;
    if (line.kind === "character") {
      const speech = [line];
      while (i + 1 < lines.length && ["direction", "dialogue", "aside"].includes(lines[i + 1]!.kind)) {
        speech.push(lines[++i]!);
      }
      const cue = line.cue!;
      if (cue.together && previous && !previous[0]!.side) {
        for (const l of previous) l.side = "left";
        for (const l of speech) l.side = "right";
        lastSpeaker = undefined;
      } else {
        line.continues = actionSince && lastSpeaker === cue.key && !cue.saysContinued;
        lastSpeaker = cue.key;
      }
      actionSince = false;
      previous = speech;
    } else if (line.kind === "action" || line.kind === "centred") {
      actionSince = true;
      previous = undefined;
    } else if (line.kind !== "blank" && line.kind !== "aside") {
      lastSpeaker = undefined;
      previous = undefined;
    }
  }
}

/** The words of a line as they are read and printed, without marks, notes or comments. */
export function wordsOf(line: Line): Run[] {
  return styledRuns(line.text, [...line.marks, ...line.asides]);
}

/** Every character who speaks, in order of appearance, as their name is first written. */
export function charactersIn(script: Script): { key: string; name: string }[] {
  const found = new Map<string, string>();
  for (const { cue } of script.lines) {
    if (cue?.key && !found.has(cue.key)) found.set(cue.key, cue.name);
  }
  return [...found].map(([key, name]) => ({ key, name }));
}

/** The scene headings, in order. */
export function scenesIn(script: Script): { line: Line; number: string; heading: string }[] {
  return script.lines
    .filter((line) => line.kind === "scene")
    .map((line) => ({
      line,
      number: line.number!,
      heading: capitals(wordsOf(line).map((run) => run.text).join("").trim()),
    }));
}
