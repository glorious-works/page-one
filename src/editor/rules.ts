import { Annotation, EditorSelection, EditorState, type Extension, type TransactionSpec } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { capitals } from "../fountain/names";
import { parse, SCENE } from "../fountain/parse";
import { capitalName, difference, remember, typedAfterEdit } from "./capitals";
import { isAfterBlank, laidOut } from "./keys";
import { bodyStart, here, reading, roomToWrite, visibleSpan } from "./reading";

/** On changes made by the title boxes and the cast page, which may touch the front of the file. */
export const editsFront = Annotation.define<boolean>();

/** The title page and cast list are only changed by their own boxes, never by typing here. */
const protectFront = EditorState.changeFilter.of((tr) => {
  const start = bodyStart(tr.startState);
  return tr.annotation(editsFront) || start === 0 ? true : [0, start];
});

/** Keeps the cursor on lines she can write on, and out of the title page and the hidden marks. */
const keepCursorOnScript = EditorState.transactionFilter.of((tr) => {
  if (!tr.selection || tr.docChanged) return tr;
  const { startState: state } = tr;
  const { gaps, script } = state.field(reading);
  const start = bodyStart(state);
  const { anchor, head, goalColumn, assoc } = tr.selection.main;
  const place = (wanted: number, forward: boolean): number => {
    const { index, line, at } = here(state, Math.max(wanted, start));
    if (gaps.has(index)) {
      const goForward = index === script.bodyLine || (forward && index + 1 < script.lines.length);
      return place(goForward ? line.from + line.text.length + 1 : line.from - 1, goForward);
    }
    const [from, to] = visibleSpan(line);
    return line.from + Math.min(Math.max(at, from), to);
  };
  const forward = head > state.selection.main.head;
  const newHead = place(head, forward);
  const newAnchor = anchor === head ? newHead : place(anchor, forward);
  if (newHead === head && newAnchor === anchor) return tr;
  const range =
    newHead === newAnchor
      ? EditorSelection.cursor(newHead, assoc, undefined, goalColumn)
      : EditorSelection.range(newAnchor, newHead, goalColumn);
  return [tr, { selection: EditorSelection.create([range]) }];
});

/** Takes away a line she started with Shift+Enter and left empty, which would split the speech. */
const tidyAfterLeaving = EditorState.transactionFilter.of((tr) => {
  const { intent, script } = tr.startState.field(reading);
  if (!intent || !tr.selection || tr.docChanged) return tr;
  const { index, line } = here(tr.startState, intent.pos);
  const hasWords = (i: number) => i >= script.bodyLine && !!script.lines[i]?.text.trim();
  if (hasWords(index) || !hasWords(index - 1) || !hasWords(index + 1)) return tr;
  if (tr.newDoc.lineAt(tr.newSelection.main.head).from === line.from) return tr;
  return [tr, { changes: { from: line.from - 1, to: line.from + line.text.length }, sequential: true }];
});

/** Layout that follows her typing: the blank lines Fountain needs, and capitals. */
const layoutAsYouType = EditorState.transactionFilter.of((tr) => {
  if (!tr.docChanged || !tr.isUserEvent("input") || tr.isUserEvent(laidOut.userEvent)) return tr;
  // Accents and other alphabets arrive in pieces. Enter puts those lines in capitals instead.
  if (tr.isUserEvent("input.type.compose") || tr.annotation(editsFront)) return tr;
  const { startState, newDoc: doc } = tr;
  const { script, intent } = startState.field(reading);
  const { index, line: before } = here(startState, startState.selection.main.from);
  const { anchor, head } = tr.newSelection.main;
  const line = doc.lineAt(head);
  const extra: TransactionSpec[] = [];

  // Typing on an empty line that touches the words above or below spaces it from them.
  if (before.text.trim() === "" && !intent && line.text.trim() !== "") {
    const hasWords = (i: number) => i >= script.bodyLine && !!script.lines[i]?.text.trim();
    if (hasWords(index + 1)) extra.push({ changes: { from: line.to, insert: "\n" }, sequential: true });
    if (hasWords(index - 1)) {
      extra.push({ changes: { from: doc.line(index + 1).from, insert: "\n" }, sequential: true });
    }
  }

  if (index === script.bodyLine) {
    const now = parse(doc.toString());
    // A first line like "Title: something" would vanish onto the title page, so it is kept here.
    if (now.bodyLine > script.bodyLine && tr.isUserEvent("input.type")) {
      return [tr, { changes: { from: bodyStart(startState), insert: "\n" }, sequential: true }];
    }
    // A pasted title page still needs a line after it to write on.
    const insert = roomToWrite(now);
    if (insert) {
      const end = doc.length + insert.length;
      return [tr, { changes: { from: doc.length, insert }, selection: { anchor: end }, sequential: true }];
    }
  }

  const isName = intent?.kind === "character" || before.kind === "character";
  const isHeading =
    !intent && isAfterBlank(startState, index) && (before.kind === "scene" || SCENE.test(line.text.trim()));
  if (line.number === index + 1 && !extra.length && (isName || isHeading)) {
    const convert = isHeading ? capitals : capitalName;
    const shown = convert(line.text);
    remember(shown, typedAfterEdit(before.text, line.text));
    if (shown !== line.text) {
      const { start, endBefore, endAfter } = difference(line.text, shown);
      const moved = (pos: number) => line.from + convert(line.text.slice(0, pos - line.from)).length;
      extra.push({
        changes: { from: line.from + start, to: line.from + endBefore, insert: shown.slice(start, endAfter) },
        selection: { anchor: moved(anchor), head: moved(head) },
        sequential: true,
      });
    }
  }
  return extra.length ? [tr, ...extra] : tr;
});

/** Brackets come in pairs at the start of a speech, because a direction needs both. */
const pairBrackets = EditorView.inputHandler.of((view, from, to, text) => {
  const { line, at } = here(view.state);
  if (from !== to || view.composing) return false;
  if (text === "(" && line.kind === "dialogue" && line.text.trim() === "") {
    view.dispatch({ changes: { from, insert: "()" }, selection: { anchor: from + 1 }, ...laidOut });
    return true;
  }
  if (text === ")" && line.kind === "direction" && line.text[at] === ")") {
    view.dispatch({ selection: { anchor: from + 1 }, userEvent: "select" });
    return true;
  }
  return false;
});

export const rules: Extension = [
  protectFront,
  tidyAfterLeaving,
  keepCursorOnScript,
  layoutAsYouType,
  pairBrackets,
];
