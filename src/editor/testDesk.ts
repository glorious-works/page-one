import { history, redo, undo } from "@codemirror/commands";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { backspace, deleteForward, enter, sameBlock, tab } from "./keys";
import { here, reading, type Target } from "./reading";
import { rules } from "./rules";

/** The editor without a screen, for tests. In what it's given and gives back, `|` is the cursor. */
export class Desk implements Target {
  state: EditorState;

  constructor(text = "|") {
    const at = text.indexOf("|");
    this.state = EditorState.create({
      doc: text.replace("|", ""),
      selection: { anchor: Math.max(at, 0) },
      extensions: [reading, rules, history()],
    });
  }

  dispatch(...specs: TransactionSpec[]) {
    this.state = this.state.update(...specs).state;
  }

  /** Types one key at a time. A new line is Enter, `⇥` is Tab, `⇧` is Shift+Enter, `⌫` Backspace. */
  type(keys: string) {
    for (const key of keys) {
      if (key === "\n") enter(this);
      else if (key === "⇥") tab(this);
      else if (key === "⇧") sameBlock(this);
      else if (key === "⌫") this.erase();
      else if (key === "⌦") deleteForward(this);
      else this.insert(key);
    }
    return this;
  }

  private insert(text: string) {
    const { from, to } = this.state.selection.main;
    this.dispatch({
      changes: { from, to, insert: text },
      selection: { anchor: from + text.length },
      userEvent: "input.type",
    });
  }

  private erase() {
    if (backspace(this)) return;
    const { from, to, empty } = this.state.selection.main;
    this.dispatch({ changes: { from: empty ? from - 1 : from, to }, userEvent: "delete.backward" });
  }

  undo = () => undo({ state: this.state, dispatch: (tr) => (this.state = tr.state) });
  redo = () => redo({ state: this.state, dispatch: (tr) => (this.state = tr.state) });

  select(anchor: number, head = anchor) {
    this.dispatch({ selection: { anchor, head }, userEvent: "select" });
    return this;
  }

  get kind() {
    return here(this.state).line.kind;
  }

  get text() {
    return this.state.doc.toString();
  }

  toString() {
    const { head } = this.state.selection.main;
    return `${this.text.slice(0, head)}|${this.text.slice(head)}`;
  }
}
