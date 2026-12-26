import {
  EditorState,
  StateEffect,
  StateField,
  type StateEffectType,
  type TransactionSpec,
} from "@codemirror/state";
import { isSpoken, parse, type Assumption, type Line, type Script } from "../fountain/parse";

/** What an editor command needs. An `EditorView` is one, and so is the small stand-in in tests. */
export interface Target {
  readonly state: EditorState;
  dispatch(...specs: TransactionSpec[]): void;
}

/** What the line being written is going to be, before its words can say so. */
export interface Intent {
  /** Where that line starts. */
  pos: number;
  kind: Assumption["kind"];
}

export const setIntent: StateEffectType<Intent | null> = StateEffect.define<Intent | null>({
  // In a chain of changes CodeMirror can pass an empty one that is shorter than the document.
  map: (intent, change) =>
    intent && !change.empty ? { ...intent, pos: change.mapPos(intent.pos, -1) } : intent,
});

export interface Reading {
  script: Script;
  intent: Intent | null;
  /** Blank lines that are only there because Fountain needs them. Shown as space, never typed on. */
  gaps: ReadonlySet<number>;
}

/** The script as the parser reads it, kept up to date with every change. */
export const reading = StateField.define<Reading>({
  create: (state) => read(state.doc.toString(), null, state),
  update(value, tr) {
    let intent = value.intent;
    if (intent && tr.docChanged) intent = { ...intent, pos: tr.changes.mapPos(intent.pos, -1) };
    for (const effect of tr.effects) if (effect.is(setIntent)) intent = effect.value;
    // An intent is about the line she is on, so it goes when she moves away.
    if (intent) {
      const line = tr.newDoc.lineAt(tr.newSelection.main.head);
      if (line.from !== tr.newDoc.lineAt(intent.pos).from) intent = null;
      else if (intent.pos !== line.from) intent = { ...intent, pos: line.from };
    }
    if (!tr.docChanged && intent === value.intent) return value;
    return read(tr.newDoc.toString(), intent, { doc: tr.newDoc });
  },
});

function read(text: string, intent: Intent | null, { doc }: Pick<EditorState, "doc">): Reading {
  const script = parse(
    text,
    intent ? { line: doc.lineAt(intent.pos).number - 1, kind: intent.kind } : undefined,
  );
  return { script, intent, gaps: findGaps(script, intent && doc.lineAt(intent.pos).number - 1) };
}

/** The first blank line after some words, and the last one before some. */
function findGaps({ lines, bodyLine }: Script, current: number | null): Set<number> {
  const gaps = new Set<number>();
  for (let first = bodyLine; first < lines.length; first++) {
    if (lines[first]!.kind !== "blank") continue;
    let last = first;
    while (lines[last + 1]?.kind === "blank") last++;
    const wordsAbove = first > bodyLine;
    const wordsBelow = last < lines.length - 1;
    const count = last - first + 1;
    if (wordsAbove && (count > 1 || wordsBelow)) gaps.add(first);
    if (wordsBelow && count > (wordsAbove ? 2 : 1)) gaps.add(last);
    first = last;
  }
  if (current !== null) gaps.delete(current);
  return gaps;
}

export interface Here {
  index: number;
  line: Line;
  /** How far along the line the cursor is. */
  at: number;
}

export function here(state: EditorState, pos = state.selection.main.head): Here {
  const docLine = state.doc.lineAt(pos);
  const index = docLine.number - 1;
  return { index, line: state.field(reading).script.lines[index]!, at: pos - docLine.from };
}

/** Where the script starts, after the title page and cast list, which are edited elsewhere. */
export function bodyStart(state: EditorState): number {
  const { lines, bodyLine } = state.field(reading).script;
  return lines[bodyLine]?.from ?? state.doc.length;
}

/** What to add to a file that is only a title page, so there is a line to write the script on. */
export function roomToWrite({ lines, bodyLine }: Script): string {
  if (bodyLine < lines.length) return "";
  return lines.at(-1)!.text.trim() ? "\n\n" : "\n";
}

/** The part of a line she can see and type in, without the marks at either end. */
export function visibleSpan({ text, marks }: Line): [from: number, to: number] {
  let from = 0;
  let to = text.length;
  for (const [a, b] of marks) {
    if (/[\^#<]/.test(text.slice(a, b))) to = Math.min(to, a);
    else from = Math.max(from, b);
  }
  return [Math.min(from, to), to];
}

/** The lines that belong with this one: a whole speech, or the lines of one action. */
export function blockAt({ lines }: Script, index: number): [first: number, last: number] {
  const { kind } = lines[index]!;
  const belongs = (i: number) => {
    const other = lines[i]?.kind;
    if (!other || other === "blank") return false;
    return isSpoken(kind) ? isSpoken(other) : other === kind && kind === "action";
  };
  let first = index;
  let last = index;
  while (lines[first]!.kind !== "character" && belongs(first - 1)) first--;
  while (belongs(last + 1) && lines[last + 1]!.kind !== "character") last++;
  return [first, last];
}
