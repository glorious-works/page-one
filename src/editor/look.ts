import type { EditorState, Extension, Range } from "@codemirror/state";
import { Decoration, EditorView, WidgetType, type DecorationSet } from "@codemirror/view";
import { readHeading } from "../fountain/heading";
import { findEmphasis } from "../fountain/inline";
import { bodyStart, here, reading, visibleSpan } from "./reading";

/** Words on the page that aren't in the file: `(CONT'D)`, and what an empty line is for. */
class Ghost extends WidgetType {
  constructor(
    readonly text: string,
    readonly name: string,
  ) {
    super();
  }
  override eq(other: Ghost) {
    return other.text === this.text && other.name === this.name;
  }
  toDOM() {
    const span = document.createElement("span");
    span.className = this.name;
    span.textContent = this.text;
    if (this.name === "prompt") span.setAttribute("aria-hidden", "true");
    return span;
  }
  override ignoreEvent() {
    return false;
  }
}

const hide = Decoration.replace({});

/** How every line looks: where it sits, its scene number, and its marks tucked away. */
function layout(state: EditorState): DecorationSet {
  const { script, gaps } = state.field(reading);
  const { lines, bodyLine } = script;
  const looks: Range<Decoration>[] = [];
  const start = bodyStart(state);
  if (start > 0) looks.push(Decoration.replace({ block: true }).range(0, start - 1));
  for (let i = bodyLine; i < lines.length; i++) {
    const line = lines[i]!;
    const names = [`is-${line.kind}`];
    if (gaps.has(i)) names.push("is-gap");
    if (line.side) names.push(`is-${line.side}`);
    if (line.sung) names.push("is-sung");
    looks.push(
      Decoration.line({
        class: names.join(" "),
        attributes: line.number ? { "data-number": line.number } : undefined,
      }).range(line.from),
    );
    for (const [a, b] of line.marks) if (b > a) looks.push(hide.range(line.from + a, line.from + b));
    for (const [a, b] of line.asides) {
      if (line.kind !== "aside") looks.push(Decoration.mark({ class: "aside" }).range(line.from + a, line.from + b));
    }
    if (line.continues) {
      const at = line.from + visibleSpan(line)[1];
      looks.push(Decoration.widget({ widget: new Ghost(" (CONT’D)", "continued"), side: 1 }).range(at));
    }
  }
  return Decoration.set(looks, true);
}

/** Emphasis shows as what it means. Its marks come back while the cursor is inside it. */
function emphasis(state: EditorState): DecorationSet {
  const { lines, bodyLine } = state.field(reading).script;
  const { from: selFrom, to: selTo } = state.selection.main;
  const looks: Range<Decoration>[] = [];
  for (const line of lines.slice(bodyLine)) {
    if (line.kind === "aside" || !/[*_]/.test(line.text)) continue;
    for (const { from, to, style, marks } of findEmphasis(line.text)) {
      const inside = selFrom <= line.from + to && selTo >= line.from + from;
      looks.push(Decoration.mark({ class: style }).range(line.from + from, line.from + to));
      for (const [a, b] of marks) {
        const mark = inside ? Decoration.mark({ class: "mark" }) : hide;
        looks.push(mark.range(line.from + a, line.from + b));
      }
    }
  }
  return Decoration.set(looks, true);
}

/** The same questions as on the buttons, so an empty line says what it is for. */
const PROMPTS: Partial<Record<string, string>> = {
  blank: "What happens?",
  action: "What happens?",
  character: "Who’s talking?",
  dialogue: "What do they say?",
};

/** What an empty line asks. Only where a new scene comes next does it point to the button. */
function onBlank(state: EditorState, index: number): string {
  if (state.doc.length === bodyStart(state)) return "Press Scene to begin, or just write.";
  const { lines } = state.field(reading).script;
  const before = lines.slice(0, index).findLast((line) => line.kind !== "blank");
  return before?.kind === "transition" ? "Press Scene to say where." : "What happens?";
}

/** The marker beside the line she is on, and its question while it's empty. */
function current(state: EditorState): DecorationSet {
  const { line, index } = here(state);
  const looks: Range<Decoration>[] = [Decoration.line({ class: "is-here" }).range(line.from)];
  const [from, to] = visibleSpan(line);
  const prompt = line.text.slice(from, to).trim() === "" ? PROMPTS[line.kind] : undefined;
  if (prompt) {
    looks.push(Decoration.widget({ widget: new Ghost(line.kind === "blank" ? onBlank(state, index) : prompt, "prompt"), side: 1 }).range(line.from + from));
  } else if (line.kind === "scene" && /^(?:\S*\.|\S+\s+)\s*$/.test(line.text) && !readHeading(line.text).place) {
    looks.push(Decoration.widget({ widget: new Ghost("where?", "prompt"), side: 1 }).range(line.from + to));
  } else if (line.kind === "scene" && /\s[-–—]\s*$/.test(line.text)) {
    looks.push(Decoration.widget({ widget: new Ghost("when?", "prompt"), side: 1 }).range(line.from + to));
  } else if (/^\s*\(\s*\)\s*$/.test(line.text)) {
    looks.push(
      Decoration.widget({ widget: new Ghost("how?", "prompt"), side: 1 }).range(line.from + line.text.indexOf("(") + 1),
    );
  }
  return Decoration.set(looks, true);
}

/** The cursor steps over hidden marks as if they weren't there. */
const stepOverMarks = EditorView.atomicRanges.of((view) => {
  const { script } = view.state.field(reading);
  return Decoration.set(
    script.lines.flatMap((line) =>
      line.marks.filter(([a, b]) => b > a).map(([a, b]) => hide.range(line.from + a, line.from + b)),
    ),
    true,
  );
});

export const look: Extension = [
  EditorView.decorations.compute([reading], layout),
  EditorView.decorations.compute([reading, "selection"], emphasis),
  EditorView.decorations.compute([reading, "selection"], current),
  stepOverMarks,
];
