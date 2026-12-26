import { history, isolateHistory, standardKeymap } from "@codemirror/commands";
import { EditorState, Text, Transaction } from "@codemirror/state";
import { EditorView, keymap, type ViewUpdate } from "@codemirror/view";
import { parse } from "../fountain/parse";
import { difference } from "./capitals";
import { keys } from "./keys";
import { look } from "./look";
import { nameList } from "./nameList";
import { reading, roomToWrite } from "./reading";
import { editsFront, rules } from "./rules";

export interface ScriptEditor {
  view: EditorView;
  /** The script as it goes in the file. Exactly what was opened, until something changes. */
  text(): string;
}

export function createEditor(options: {
  text: string;
  cursor?: number;
  onUpdate: (update: ViewUpdate) => void;
}): ScriptEditor {
  const opened = options.text;
  // Split only where the parser does, so that both count the same lines.
  const shown = Text.of((opened + roomToWrite(parse(opened))).split("\n"));
  const { lines, bodyLine } = parse(shown.toString());
  const cursor = Math.min(Math.max(options.cursor ?? 0, lines[bodyLine]!.from), shown.length);
  const state = EditorState.create({
    doc: shown,
    selection: { anchor: cursor },
    extensions: [
      reading,
      rules,
      nameList,
      keys,
      history(),
      // Ctrl+Z and Ctrl+Y are the studio's: they have to work from the other boxes too.
      keymap.of([...standardKeymap]),
      look,
      EditorView.lineWrapping,
      // Keeps some of the page in view above and below the line she is writing.
      EditorView.scrollMargins.of(() => ({ top: 60, bottom: 130 })),
      EditorView.contentAttributes.of({
        "aria-label": "Your script",
        lang: "en-GB",
        spellcheck: "true",
        autocorrect: "off",
        autocapitalize: "off",
      }),
      EditorView.updateListener.of(options.onUpdate),
    ],
  });
  const view = new EditorView({ state });
  return {
    view,
    text: () => (view.state.doc.eq(state.doc) ? opened : view.state.doc.toString()),
  };
}

/** Changes the title page or cast list from their own boxes, as part of the same undo history. */
export function editFront(view: EditorView, change: { from: number; to: number; insert: string }) {
  const before = view.state.sliceDoc(change.from, change.to);
  const { start, endBefore, endAfter } = difference(before, change.insert);
  if (start === endBefore && start === endAfter) return;
  const changes = view.state.changes({
    from: change.from + start,
    to: change.from + endBefore,
    insert: change.insert.slice(start, endAfter),
  });
  view.dispatch({
    changes,
    // The cursor in the script stays with the script, even at its very start.
    selection: view.state.selection.map(changes, 1),
    annotations: [editsFront.of(true), Transaction.userEvent.of("input.type")],
  });
}

/** Makes whatever is typed next its own step to undo. For moving from one box to another. */
export const startUndoStep = (view: EditorView) => view.dispatch({ annotations: isolateHistory.of("full") });
