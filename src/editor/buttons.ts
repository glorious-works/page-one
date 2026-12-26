import type { EditorState, TransactionSpec } from "@codemirror/state";
import { capitals, nameKey } from "../fountain/names";
import { isSpoken, SCENE, type Line } from "../fountain/parse";
import { capitalName, remember, typedAs } from "./capitals";
import { isAfterBlank, knownNames, laidOut, readsAsNewCue, toSpeech, writtenName } from "./keys";
import { blockAt, here, reading, setIntent, visibleSpan, type Target } from "./reading";
import { freshLine } from "./space";

/**
 * What the buttons do. Each returns nothing when it worked, or a sentence saying what it needs.
 *
 * With the cursor at the end of a finished line, a button starts the next line, because that is
 * what she wants after writing one. Anywhere else in the line it changes that line. The cases
 * where the end of the line is still about that line are spelled out below.
 */
type Outcome = string | undefined;

interface Place {
  state: EditorState;
  before: TransactionSpec[];
}

const HAS_NAME = /\p{L}/u;

/** Clears a name or a pair of brackets she started and left empty, so the line is empty again. */
function withoutUnwritten({ state }: Target): Place {
  const { index, line } = here(state);
  const { lines } = state.field(reading).script;
  const words = line.text.slice(...visibleSpan(line));
  if (line.text === "" || !/^\s*(\(\s*\)?)?\s*$/.test(words)) return { state, before: [] };
  // Empty brackets in the middle of a speech take their line with them, so the speech stays whole.
  const isInside = line.kind === "direction" && !!lines[index + 1]?.text.trim();
  const from = isInside ? line.from - 1 : line.from;
  const clear: TransactionSpec = {
    changes: { from, to: line.from + line.text.length },
    selection: { anchor: from },
  };
  return { state: state.update({ ...clear, filter: false }).state, before: [clear] };
}

/** Starts a new line, where she is if it's empty or after what she's in, and writes on it. */
function startLine(target: Target, write: (pos: number) => TransactionSpec) {
  const { state, before } = withoutUnwritten(target);
  const { change, pos } = freshLine(state);
  target.dispatch(
    ...before,
    { changes: change, selection: { anchor: pos }, effects: setIntent.of(null), sequential: true },
    { ...write(pos), sequential: true },
    laidOut,
  );
}

/** Tries several steps out first, then makes them as one change, so one undo takes it all back. */
function asOneChange(target: Target, steps: (target: Target) => void) {
  let { state } = target;
  let changes = state.changes();
  steps({
    get state() {
      return state;
    },
    dispatch(...specs) {
      const step = state.update(...specs);
      changes = changes.compose(step.changes);
      state = step.state;
    },
  });
  target.dispatch({
    changes,
    selection: state.selection,
    effects: setIntent.of(state.field(reading).intent),
    ...laidOut,
  });
}

/** Leaves an empty line after the one just written, ready for what comes next. */
function moveOn(target: Target) {
  const { change, pos } = freshLine(target.state);
  target.dispatch({ changes: change, selection: { anchor: pos }, ...laidOut });
}

/** Turns the line she is on into something else, with a blank line on whichever sides need one. */
function changeLine(target: Target, words: string, kind: "action" | "character") {
  const { state } = target;
  const { index, line } = here(state);
  const { lines, bodyLine } = state.field(reading).script;
  const touches = (i: number) => i >= bodyLine && !!lines[i]?.text.trim();
  const above = touches(index - 1) ? "\n" : "";
  const below = kind === "action" && touches(index + 1) ? "\n" : "";
  const pos = line.from + above.length;
  target.dispatch({
    changes: { from: line.from, to: line.from + line.text.length, insert: above + words + below },
    selection: { anchor: pos + words.length },
    effects: setIntent.of({ pos, kind }),
    ...laidOut,
  });
}

/** The words on a line, without marks, and without the brackets of a direction. */
function wordsOn(line: Line): string {
  const words = line.text.slice(...visibleSpan(line)).trim();
  return line.kind === "direction" ? words.replace(/^\(\s*|\s*\)$/g, "") : words;
}

function isAtEnd(state: EditorState): boolean {
  const { line, at } = here(state);
  return at >= visibleSpan(line)[1];
}

export function pressAction(target: Target): Outcome {
  const { state } = target;
  const { index, line } = here(state);
  const { lines } = state.field(reading).script;
  const words = wordsOn(line);
  // These are about the line she's on even from its end: a name with nothing said under it, and
  // action typed straight under a speech, which Fountain can only read as more of the speech.
  const isLoneName = line.kind === "character" && !lines[index + 1]?.text.trim();
  const isUnderSpeech = line.kind === "dialogue" && lines[index - 1]!.kind === "dialogue";
  const changes = words && line.kind !== "action" && (!isAtEnd(state) || isLoneName || isUnderSpeech);
  if (!changes) {
    if (words && line.kind === "action" && !isAtEnd(state)) return;
    startLine(target, (pos) => ({ effects: setIntent.of({ pos, kind: "action" }) }));
    return;
  }
  const typed = wordsOn({ ...line, text: typedAs(line.text) });
  // Words that would still read as a heading or a cut need Fountain's mark for action.
  const looksOtherwise = SCENE.test(typed) || (/TO:$/.test(typed) && typed === capitals(typed));
  changeLine(target, looksOtherwise ? `!${typed}` : typed, "action");
}

export function pressCharacter(target: Target): Outcome {
  const { state } = target;
  const { index, line } = here(state);
  if (line.kind === "character") return;
  const words = wordsOn(line);
  if (!words || (isAtEnd(state) && !isPlainlyName(state, index, words))) {
    startLine(target, (pos) => ({ effects: setIntent.of({ pos, kind: "character" }) }));
    return;
  }
  const known = knownNames(state).find((name) => name.key === nameKey(words));
  const name = known ? writtenName(known.name) : capitalName(words);
  remember(name, words);
  changeLine(target, SCENE.test(name) ? `@${name}` : name, "character");
}

/** A line she has just typed that can only be a name: a known one, or a single word. */
function isPlainlyName(state: EditorState, index: number, words: string): boolean {
  const { kind } = state.field(reading).script.lines[index]!;
  if (kind !== "action" && kind !== "dialogue") return false;
  if (knownNames(state).some((name) => name.key === nameKey(words))) return true;
  if (kind === "dialogue" || !isAfterBlank(state, index)) return false;
  return /^[\p{L}'’-]+(?: \d+)?$/u.test(words) || readsAsNewCue(words);
}

export function pressDirection(target: Target): Outcome {
  const { state } = target;
  const { index, line } = here(state);
  const { lines } = state.field(reading).script;
  if (!isSpoken(line.kind)) return "A direction goes inside a speech. Press Character first.";
  if (line.kind === "direction") return;
  if (line.kind === "character") {
    if (!HAS_NAME.test(wordsOn(line))) return "Write who’s talking first.";
    if (lines[index + 1]?.kind === "direction") {
      target.dispatch(...toSpeech(state, index), laidOut);
      return;
    }
    const [start, end] = visibleSpan(line);
    const name = capitalName(line.text.slice(start, end));
    const lineEnd = line.from + line.text.length;
    target.dispatch({
      changes: [
        { from: line.from + start, to: line.from + end, insert: name },
        { from: lineEnd, insert: "\n()" },
      ],
      selection: { anchor: lineEnd + name.length - (end - start) + 2 },
      ...laidOut,
    });
    return;
  }
  // Under the name, or just above the part of the speech she is in.
  const above = lines[index - 1]!;
  if (above.kind === "direction") {
    target.dispatch({ selection: { anchor: above.from + Math.max(1, above.text.trimEnd().length - 1) }, ...laidOut });
    return;
  }
  const insert = line.text.trim() === "" ? "()" : "()\n";
  target.dispatch({
    changes: { from: line.from, to: insert === "()" ? line.from + line.text.length : line.from, insert },
    selection: { anchor: line.from + 1 },
    ...laidOut,
  });
}

/** The speech the cursor is in, or the one just above an empty line. */
export function speechAt(state: EditorState): { cue: Line; first: number; last: number } | undefined {
  const { script } = state.field(reading);
  let { index } = here(state);
  if (script.lines[index]!.kind === "blank") index = previousWords(state, index);
  if (index < script.bodyLine || !isSpoken(script.lines[index]!.kind)) return;
  const [first, last] = blockAt(script, index);
  const cue = script.lines[first]!;
  return cue.kind === "character" && cue.cue?.key ? { cue, first, last } : undefined;
}

function previousWords(state: EditorState, index: number): number {
  const { lines, bodyLine } = state.field(reading).script;
  do index--;
  while (index >= bodyLine && (lines[index]!.kind === "blank" || lines[index]!.kind === "aside"));
  return index;
}

export function pressTogether(target: Target): Outcome {
  const { state } = target;
  const { script } = state.field(reading);
  const speech = speechAt(state);
  if (!speech) return "Together needs somebody talking first. Press Character.";
  const { cue, first, last } = speech;

  const above = previousWords(state, first);
  let below = last + 1;
  while (["blank", "aside"].includes(script.lines[below]?.kind ?? "")) below++;
  const next = script.lines[below];
  const hasSpeechAbove = above >= script.bodyLine && isSpoken(script.lines[above]!.kind) && !script.lines[above]!.side;
  const hasSpeechBelow = next?.kind === "character" && !next.side;

  const right = cue.side === "left" ? next : cue;
  if (cue.side && right?.cue?.together) {
    const [, end] = visibleSpan(right);
    target.dispatch({ changes: { from: right.from + end, to: right.from + right.text.length }, ...laidOut });
    return;
  }
  const second = hasSpeechAbove ? cue : hasSpeechBelow ? next : undefined;
  if (second) {
    const end = second.from + second.text.trimEnd().length;
    target.dispatch({ changes: { from: end, to: second.from + second.text.length, insert: " ^" }, ...laidOut });
    return;
  }
  // Only one speech so far, so this starts the one beside it.
  startLine(target, (pos) => ({
    changes: { from: pos, insert: " ^" },
    selection: { anchor: pos },
    effects: setIntent.of({ pos, kind: "character" }),
  }));
}

export function pressCutTo(target: Target): Outcome {
  asOneChange(target, (steps) => {
    startLine(steps, (pos) => ({
      changes: { from: pos, insert: "CUT TO:" },
      selection: { anchor: pos + 7 },
    }));
    moveOn(steps);
  });
  return undefined;
}

/** The heading the Scene button would change, or nothing if it would start a new scene. */
export function headingToChange(state: EditorState): { heading?: Line; words: string } {
  const { line } = here(state);
  const words = wordsOn(line);
  if (line.kind === "scene") return { heading: line, words };
  return { words: line.kind === "action" && words && !isAtEnd(state) ? words : "" };
}

/** Writes a heading: over the line she's on when it's one, or when she's in the middle of it. */
export function writeScene(target: Target, heading: string) {
  const { state } = target;
  const { line } = here(state);
  const { heading: existing, words } = headingToChange(state);
  if (existing) {
    const [, end] = visibleSpan(line);
    target.dispatch({
      changes: { from: line.from, to: line.from + end, insert: heading },
      selection: { anchor: line.from + heading.length },
      ...laidOut,
    });
    return;
  }
  asOneChange(target, (steps) => {
    if (words) changeLine(steps, heading, "action");
    else {
      startLine(steps, (pos) => ({
        changes: { from: pos, insert: heading },
        selection: { anchor: pos + heading.length },
      }));
    }
    moveOn(steps);
  });
}

export const EXTENSIONS = { "V.O.": /^\(\s*v\.?\s*o\.?\s*\)$/i, "O.S.": /^\(\s*o\.?\s*[sc]\.?\s*\)$/i } as const;
export type Extension = keyof typeof EXTENSIONS;

/** Adds or takes away `(V.O.)` or `(O.S.)` after the name of whoever is talking. */
export function toggleExtension(target: Target, extension: Extension) {
  const { state } = target;
  const { line } = here(state);
  const cue = line.kind === "character" ? line : speechAt(state)?.cue;
  if (!cue) return;
  const [start, end] = visibleSpan(cue);
  const shown = cue.text.slice(start, end);
  const has = (cue.cue?.extensions ?? []).some((e) => EXTENSIONS[extension].test(e));
  // Being heard from off screen and being a voice-over are different things, so one replaces the other.
  let written = shown.replace(/\s*\([^()]*\)/g, (part) =>
    Object.values(EXTENSIONS).some((pattern) => pattern.test(part.trim())) ? "" : part,
  );
  if (!has) {
    const bare = written.search(/\s*\(/);
    const at = bare < 0 ? written.trimEnd().length : bare;
    written = `${written.slice(0, at)} (${extension})${written.slice(at)}`;
  }
  const { main } = state.selection;
  const nameEnd = cue.from + start + shown.replace(/\s*\(.*$/, "").length;
  target.dispatch({
    changes: { from: cue.from + start, to: cue.from + end, insert: written },
    selection: main.head >= cue.from && main.head <= cue.from + end ? { anchor: Math.min(main.head, nameEnd) } : undefined,
    ...laidOut,
  });
}
