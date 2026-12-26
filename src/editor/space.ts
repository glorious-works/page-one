import type { ChangeSpec, EditorState } from "@codemirror/state";
import { blockAt, here, reading, type Reading } from "./reading";

/**
 * The run of blank lines between two pieces of script. She sees and counts only the empty lines
 * she made; the blank lines Fountain needs on either side of them are looked after here.
 */
export interface Space {
  /** Everything from the end of the words above to the start of the words below. */
  from: number;
  to: number;
  above: boolean;
  below: boolean;
  /** Line indexes of the empty lines she can see. */
  empty: number[];
}

/** The space that starts after line `index`, which may be a line with words or an empty one. */
export function spaceAround({ script, gaps }: Reading, index: number): Space {
  const { lines, bodyLine } = script;
  const isBlank = (i: number) => lines[i]!.text.trim() === "";
  let first = index;
  if (isBlank(index)) while (first > bodyLine && isBlank(first - 1)) first--;
  else first++;
  let last = first - 1;
  while (last + 1 < lines.length && isBlank(last + 1)) last++;
  const above = first > bodyLine;
  const below = last + 1 < lines.length;
  const end = lines.at(-1)!;
  const empty = [];
  for (let i = first; i <= last; i++) if (!gaps.has(i)) empty.push(i);
  return {
    from: above ? lines[first - 1]!.from + lines[first - 1]!.text.length : lines[bodyLine]!.from,
    to: below ? lines[last + 1]!.from : end.from + end.text.length,
    above,
    below,
    empty,
  };
}

/** Makes a space hold exactly this many empty lines, and says where the first of them starts. */
export function resize(space: Space, empty: number): { change: ChangeSpec; first: number } {
  const { from, to, above, below } = space;
  let count = 0;
  if (above && below) count = empty ? empty + 3 : 2;
  else if (above || below) count = empty ? empty + 1 : 0;
  else count = Math.max(0, empty - 1);
  return {
    change: { from, to, insert: "\n".repeat(count) },
    first: from + (above ? 2 : 0),
  };
}

/**
 * An empty line ready for something new, with the blank lines Fountain needs around it: the line
 * she is on if it's empty, or a new one after the speech or action she is in.
 */
export function freshLine(state: EditorState): { change: ChangeSpec; pos: number } {
  const read = state.field(reading);
  const { index, line } = here(state);
  const isEmpty = line.text.trim() === "";
  const space = spaceAround(read, isEmpty ? index : blockAt(read.script, index)[1]);
  const { change, first } = resize(space, Math.max(1, space.empty.length));
  return { change, pos: first + (isEmpty ? Math.max(0, space.empty.indexOf(index)) : 0) };
}
