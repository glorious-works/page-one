import { EditorSelection, Prec, type EditorState, type Extension, type TransactionSpec } from "@codemirror/state";
import { keymap, type EditorView } from "@codemirror/view";
import { capitals, looksLikeCue, nameKey } from "../fountain/names";
import { charactersIn, isSpoken } from "../fountain/parse";
import { capitalName, remember } from "./capitals";
import { here, reading, setIntent, visibleSpan, type Target } from "./reading";
import { freshLine, resize, spaceAround } from "./space";

/** Marks changes that have already seen to their own layout, so typing rules leave them alone. */
export const laidOut = { userEvent: "input.layout", scrollIntoView: true, sequential: true } as const;

/** Things children write in capitals that nobody says. Only affects what Enter does next. */
const NOT_A_NAME = /^(the end|end|fin|later|meanwhile|suddenly|blackout|interval|intermission|int|ext)$/i;

/** Headings written another way. The list offers to put them right, but nobody is called this. */
const LIKE_A_HEADING = /^(?:(?:interior|exterior)\b|(?:inside|outside|indoors|outdoors)(?: (?:the|a|an|my|our|his|her|their)\b|.* - ))/i;

/** `INT: KITCHEN` or `INT, KITCHEN`, where Fountain only knows a full stop. */
const NEARLY_A_SCENE = /^(\s*(?:int|ext|int\.?\/ext|ext\.?\/int|i\/e))[:;,](?=\s*\p{L})/iu;

/** `cut to:` on a line of its own, typed without the capitals Fountain needs. */
const JUMP = /^(?:(?:smash |jump |match )?cut|fade|dissolve) to:$/i;

/** Whether pressing Enter after this line should go on to what they say. */
export function readsAsNewCue(text: string): boolean {
  const words = text.trim();
  return (
    looksLikeCue(words) &&
    /[\p{L}\p{N}].*[\p{L}\p{N}]/u.test(words) &&
    !/[.!?…:,;"”♪]$/.test(words) &&
    !NOT_A_NAME.test(words) &&
    !LIKE_A_HEADING.test(words)
  );
}

/** How a name is written in the file. One that isn't all capitals needs Fountain's `@`. */
export const writtenName = (name: string) => (name === capitals(name) ? name : `@${name}`);

export const knownNames = (state: EditorState) => charactersIn(state.field(reading).script);

export function isAfterBlank(state: EditorState, index: number): boolean {
  const { lines, bodyLine } = state.field(reading).script;
  return index <= bodyLine || lines[index - 1]!.kind === "blank";
}

/** Cuts any selected text first, so that commands only ever deal with a cursor. */
export function withoutSelection({ state }: Target): { state: EditorState; before: TransactionSpec[] } {
  const { from, to, empty } = state.selection.main;
  if (empty) return { state, before: [] };
  const cut: TransactionSpec = { changes: { from, to }, selection: { anchor: from } };
  return { state: state.update({ ...cut, filter: false }).state, before: [cut] };
}

/** Goes on to a character's speech: the one already there, or a new line for it. */
export function toSpeech(state: EditorState, index: number, name?: string): TransactionSpec[] {
  const { lines } = state.field(reading).script;
  const line = lines[index]!;
  const [start, end] = visibleSpan(line);
  const shown = line.text.slice(start, end);
  const written = name ?? capitalName(shown);
  const changes = written === shown ? [] : [{ from: line.from + start, to: line.from + end, insert: written }];
  const lineEnd = line.from + line.text.length + written.length - shown.length;
  const next = lines[index + 1];
  if (next && next.text.trim() !== "") {
    return [{ changes, selection: { anchor: lineEnd + 1 + next.text.length } }];
  }
  return [{ changes }, newSpeechLine(lineEnd)];
}

const newSpeechLine = (pos: number, close = ""): TransactionSpec => ({
  changes: { from: pos, insert: `${close}\n` },
  selection: { anchor: pos + close.length + 1 },
  effects: setIntent.of({ pos: pos + close.length + 1, kind: "dialogue" }),
  sequential: true,
});

/**
 * Where a line comes apart. A `!` or a full stop stays with the word before it, because at the
 * start of a line Fountain takes it for a mark, and it would vanish from the page.
 */
const splitAt = (text: string, at: number) => (at > 0 && /^[!.](?=[^\s!?.])/.test(text.slice(at)) ? at + 1 : at);

/** Enter goes on to whatever comes next. See the table in docs/spec.md. */
export function enter(target: Target): boolean {
  const { state, before } = withoutSelection(target);
  const send = (...specs: TransactionSpec[]) => {
    target.dispatch(...before, ...specs.map((spec) => ({ ...spec, sequential: true })), laidOut);
    return true;
  };
  const read = state.field(reading);
  const { index, line, at } = here(state);
  const [start, end] = visibleSpan(line);
  const words = line.text.slice(start, end);
  const lineEnd = line.from + line.text.length;
  const next = read.script.lines[index + 1];
  const nextInSpeech = next && next.text.trim() !== "" ? next : undefined;

  if (words.trim() === "") {
    // Pressing Enter on a name or a speech she hasn't started changes her mind about it.
    if (read.intent?.kind === "character") {
      return send({ changes: { from: line.from, to: lineEnd }, effects: setIntent.of(null) });
    }
    if (read.intent) {
      const { change, pos } = freshLine(state);
      return send({ changes: change, selection: { anchor: pos }, effects: setIntent.of(null) });
    }
    return send({ changes: { from: line.from, insert: "\n" }, selection: { anchor: line.from + 1 } });
  }

  if (at <= start && (line.kind === "character" || !isSpoken(line.kind))) {
    // At the start of a line, Enter makes room above it.
    const space = spaceAbove(state, index);
    const { change } = resize(space, space.empty.length + 1);
    const grown = state.changes(change).newLength - state.doc.length;
    return send({ changes: change, selection: { anchor: line.from + grown + at } });
  }

  if (line.kind === "character") return send(...toSpeech(state, index));

  // A direction still missing its closing bracket reads as speech, but only one thing starts so.
  const isOpenDirection = line.kind === "dialogue" && !nextInSpeech && /^\s*\([^)]*$/.test(line.text);
  if (line.kind === "direction" || isOpenDirection) {
    if (/^\s*\(\s*\)?\s*$/.test(line.text)) {
      // Nothing between the brackets, so there is no direction after all.
      return nextInSpeech
        ? send({
            changes: { from: line.from, to: lineEnd + 1 },
            selection: { anchor: line.from + nextInSpeech.text.length },
          })
        : send({
            changes: { from: line.from, to: lineEnd },
            effects: setIntent.of({ pos: line.from, kind: "dialogue" }),
          });
    }
    const close = line.text.trimEnd().endsWith(")") ? "" : ")";
    return nextInSpeech
      ? send({
          changes: { from: lineEnd, insert: close },
          selection: { anchor: lineEnd + close.length + 1 + nextInSpeech.text.length },
        })
      : send(newSpeechLine(lineEnd, close));
  }

  if (at < end) {
    // In the middle of a line, what's after the cursor becomes a line of its own.
    const pos = line.from + splitAt(line.text, at);
    const insert = at <= start ? "\n" : "\n\n";
    return send({ changes: { from: pos, insert }, selection: { anchor: pos + insert.length } });
  }

  // The full stop goes where she put another mark, and the line becomes a scene.
  const isNearlyScene = line.kind !== "scene" && !isSpoken(line.kind) && isAfterBlank(state, index) && NEARLY_A_SCENE.test(line.text);
  if (!isNearlyScene && line.kind === "action" && isAfterBlank(state, index) && read.intent?.kind !== "action") {
    const known = knownNames(state).find((name) => name.key === nameKey(words));
    if (known) return send(...toSpeech(state, index, writtenName(known.name)));
    if (readsAsNewCue(words)) return send(...toSpeech(state, index));
  }
  const isJump = line.kind === "action" && isAfterBlank(state, index) && JUMP.test(words.trim());
  const becomes = isNearlyScene ? capitals(line.text.replace(NEARLY_A_SCENE, "$1.")) : isJump ? capitals(line.text) : "";
  if (becomes) remember(becomes, line.text);

  const space = spaceAround(read, index);
  // The blank line at the very end of a file is there already, so it is the new line.
  const isFileEnd = !space.below && space.to - space.from === 1;
  const { change, first } = resize(space, isFileEnd ? 1 : space.empty.length + 1);
  return send(
    { changes: change, selection: { anchor: first } },
    // Last, because some words are longer in capitals and would move everything after them.
    ...(becomes ? [{ changes: { from: line.from, to: lineEnd, insert: becomes } }] : []),
  );
}

/** The space that ends just above a line with words on it. */
function spaceAbove(state: EditorState, index: number) {
  const read = state.field(reading);
  if (index > read.script.bodyLine) return spaceAround(read, index - 1);
  const { from } = read.script.lines[index]!;
  return { from, to: from, above: false, below: true, empty: [] };
}

/** Shift+Enter: another line of the same speech or the same action. */
export function sameBlock(target: Target): boolean {
  const { state, before } = withoutSelection(target);
  const { line, at } = here(state);
  if (line.text.trim() === "" && state.field(reading).intent) return true;
  if (line.kind !== "dialogue" && line.kind !== "action") return enter(target);
  const pos = line.from + splitAt(line.text, at) + 1;
  target.dispatch(
    ...before,
    {
      changes: { from: pos - 1, insert: "\n" },
      selection: { anchor: pos },
      effects: setIntent.of({ pos, kind: line.kind }),
      sequential: true,
    },
    laidOut,
  );
  return true;
}

export function backspace(target: Target): boolean {
  const { state } = target;
  if (!state.selection.main.empty) return false;
  const read = state.field(reading);
  const { lines, bodyLine } = read.script;
  const { index, line, at } = here(state);
  const [start] = visibleSpan(line);
  const lineEnd = line.from + line.text.length;
  const send = (spec: TransactionSpec) => {
    target.dispatch({ ...spec, userEvent: "delete.backward", scrollIntoView: true });
    return true;
  };

  if (/^\s*\(\s*\)\s*$/.test(line.text) && line.kind === "direction" && at === line.text.indexOf("(") + 1) {
    return send({
      changes: { from: line.from, to: lineEnd },
      effects: setIntent.of({ pos: line.from, kind: "dialogue" }),
    });
  }
  if (at > start) return false;

  const above = index > bodyLine ? lines[index - 1]! : undefined;
  if (line.text.trim() === "") {
    // Back from a speech she hasn't started to the name above it, which is still a name.
    if (above && above.text.trim() !== "" && read.intent) {
      return send({
        changes: { from: line.from - 1, to: lineEnd },
        selection: { anchor: line.from - 1 },
        effects: setIntent.of(above.kind === "character" ? { pos: above.from, kind: "character" } : null),
      });
    }
    return removeEmptyLine(send, state, index, "up");
  }
  if (above && above.text.trim() !== "") {
    return start > 0 ? send({ changes: { from: line.from - 1, to: line.from + start } }) : false;
  }
  const space = spaceAbove(state, index);
  if (space.empty.length) {
    const { change } = resize(space, space.empty.length - 1);
    const grown = state.changes(change).newLength - state.doc.length;
    return send({ changes: change, selection: { anchor: line.from + grown + start } });
  }
  if (!space.above) return true;
  return send({
    changes: { from: space.from, to: line.from + start },
    selection: { anchor: space.from },
  });
}

export function deleteForward(target: Target): boolean {
  const { state } = target;
  if (!state.selection.main.empty) return false;
  const { index, line, at } = here(state);
  const send = (spec: TransactionSpec) => {
    target.dispatch({ ...spec, userEvent: "delete.forward", scrollIntoView: true });
    return true;
  };
  if (line.text.trim() === "") return removeEmptyLine(send, state, index, "down");
  if (at < visibleSpan(line)[1]) return false;
  const pos = line.from + at;
  const space = spaceAround(state.field(reading), index);
  if (space.empty.length) {
    const { change } = resize(space, space.empty.length - 1);
    return send({ changes: change, selection: { anchor: pos } });
  }
  if (!space.below) return true;
  return send({ changes: { from: pos, to: space.to }, selection: { anchor: pos } });
}

/** Takes away the empty line she is on, and goes to whatever is next in that direction. */
function removeEmptyLine(
  send: (spec: TransactionSpec) => boolean,
  state: EditorState,
  index: number,
  towards: "up" | "down",
): boolean {
  const space = spaceAround(state.field(reading), index);
  const left = space.empty.length - 1;
  const { change, first } = resize(space, left);
  const place = space.empty.indexOf(index) - (towards === "up" ? 1 : 0);
  let anchor = first + place;
  if (place < 0) anchor = space.above ? space.from : first;
  if (place >= left) anchor = space.below ? state.changes(change).mapPos(space.to, 1) : first + left - 1;
  if (left === 0 && (!space.below || (towards === "up" && space.above))) anchor = space.from;
  return send({ changes: change, selection: { anchor }, effects: setIntent.of(null) });
}

/** Tab on an empty line starts a name. In a speech not started yet, a direction makes more sense. */
export function tab(target: Target): boolean {
  const { state } = target;
  const { line } = here(state);
  if (!state.selection.main.empty || line.text.trim() !== "") return false;
  if (state.field(reading).intent?.kind === "character") return false;
  if (line.kind === "dialogue") {
    target.dispatch({
      changes: { from: line.from, to: line.from + line.text.length, insert: "()" },
      selection: { anchor: line.from + 1 },
      ...laidOut,
    });
    return true;
  }
  const { change, pos } = freshLine(state);
  target.dispatch({
    changes: change,
    selection: { anchor: pos },
    effects: setIntent.of({ pos, kind: "character" }),
    ...laidOut,
  });
  return true;
}

/** Up and down go from words to words, stepping over blank lines that are only space. */
const vertical = (forward: boolean, extend: boolean) => (view: EditorView) => {
  const { main } = view.state.selection;
  const { gaps } = view.state.field(reading);
  let next = main.empty || extend ? main : EditorSelection.cursor(forward ? main.to : main.from);
  for (;;) {
    const moved = view.moveVertically(next, forward);
    if (moved.head === next.head) break;
    next = moved;
    if (!gaps.has(view.state.doc.lineAt(next.head).number - 1)) break;
  }
  const selection = extend ? EditorSelection.range(main.anchor, next.head, next.goalColumn) : next;
  view.dispatch({ selection, scrollIntoView: true, userEvent: "select" });
  return true;
};

export const keys: Extension = Prec.high(
  keymap.of([
    { key: "Enter", run: enter, shift: sameBlock },
    { key: "Backspace", run: backspace, shift: backspace },
    { key: "Mod-Backspace", run: backspace },
    { key: "Delete", run: deleteForward },
    { key: "Mod-Delete", run: deleteForward },
    { key: "Tab", run: tab },
    { key: "ArrowUp", run: vertical(false, false), shift: vertical(false, true) },
    { key: "ArrowDown", run: vertical(true, false), shift: vertical(true, true) },
  ]),
);
