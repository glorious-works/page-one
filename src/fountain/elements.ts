import type { Run } from "./inline";
import { isSpoken, wordsOf, type Line, type Script } from "./parse";

export interface Speech {
  /** The name and anything in brackets after it, without a `(CONT'D)`. */
  name: string;
  /** Says `(CONT'D)`, whether the file does or it has been worked out. */
  continued: boolean;
  parts: { kind: "direction" | "dialogue"; words: Run[] }[];
}

/** The pieces of a script that are printed, in order. */
export type Element =
  | { kind: "scene"; words: Run[]; number: string }
  | { kind: "action"; lines: Run[][] }
  | { kind: "centred" | "transition"; words: Run[] }
  | { kind: "speech"; speech: Speech }
  | { kind: "together"; left: Speech; right: Speech }
  | { kind: "break" };

/** Groups lines into the pieces that get printed. Notes, comments and blank lines are left out. */
export function elementsOf({ lines, bodyLine }: Script): Element[] {
  const elements: Element[] = [];
  for (let i = bodyLine; i < lines.length; i++) {
    const line = lines[i]!;
    switch (line.kind) {
      case "scene":
        elements.push({ kind: "scene", words: shout(wordsOf(line)), number: line.number! });
        break;
      case "centred":
      case "transition":
        elements.push({ kind: line.kind, words: wordsOf(line) });
        break;
      case "break":
        elements.push({ kind: "break" });
        break;
      case "action": {
        const block = [printed(line)];
        for (; ["action", "aside"].includes(lines[i + 1]?.kind ?? ""); i++) {
          if (lines[i + 1]!.kind === "action") block.push(printed(lines[i + 1]!));
        }
        elements.push({ kind: "action", lines: block });
        break;
      }
      case "character": {
        const speech = speechFrom(line);
        for (; isSpoken(lines[i + 1]?.kind ?? "blank") || lines[i + 1]?.kind === "aside"; i++) {
          const next = lines[i + 1]!;
          if (next.kind === "character") break;
          if (next.kind !== "aside") {
            speech.parts.push({ kind: next.kind as "direction" | "dialogue", words: printed(next) });
          }
        }
        const before = elements.at(-1);
        if (line.side === "right" && before?.kind === "speech") {
          elements[elements.length - 1] = { kind: "together", left: before.speech, right: speech };
        } else elements.push({ kind: "speech", speech });
        break;
      }
    }
  }
  return elements;
}

const shout = (runs: Run[]) => runs.map((run) => ({ ...run, text: run.text.toLocaleUpperCase("en-GB") }));

const printed = (line: Line): Run[] =>
  line.sung ? wordsOf(line).map((run) => ({ ...run, italic: true })) : wordsOf(line);

function speechFrom(line: Line): Speech {
  const { name, extensions, saysContinued } = line.cue!;
  return {
    name: [name, ...extensions].join(" "),
    continued: saysContinued || !!line.continues,
    parts: [],
  };
}
