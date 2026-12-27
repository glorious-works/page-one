import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { charactersIn, parse, scenesIn, wordsOf, type Kind } from "./parse";
import { plain } from "./inline";

const sample = readFileSync(new URL("../fixtures/the-last-biscuit.fountain", import.meta.url), "utf8");

const kinds = (text: string) => parse(text).lines.map((line) => line.kind);
const kindOf = (text: string, line: string): Kind =>
  parse(text).lines.find((l) => l.text === line)!.kind;
const words = (text: string) => parse(text).lines.map((line) => plain(wordsOf(line)));

test("the sample's scene headings are found however they are punctuated", () => {
  expect(scenesIn(parse(sample)).map(({ number, heading }) => [number, heading])).toEqual([
    ["1", "INT.KITCHEN.DAY"],
    ["2", "INT. HALLWAY. DAY"],
    ["3", "EXT. GARDEN - NIGHT"],
  ]);
});

test("the sample's characters are the same person however their name is spaced", () => {
  expect(charactersIn(parse(sample)).map((c) => c.name)).toEqual([
    "ROBOT 1",
    "ROBOT 2",
    "EVERYONE",
    "NARRATOR",
  ]);
});

test("the sample's lines are what they look like", () => {
  expect(kindOf(sample, "(gasping)")).toBe("direction");
  expect(kindOf(sample, "EXCUSE ME!")).toBe("dialogue");
  expect(kindOf(sample, "ROBOT 2 slides the plate away")).toBe("action");
  expect(kindOf(sample, "♪one last biscuit, who will it be♪")).toBe("dialogue");
  expect(kindOf(sample, "NARRATOR (V.O.)")).toBe("character");
  expect(kindOf(sample, "CUT TO:")).toBe("transition");
  expect(kindOf(sample, "ALL laugh")).toBe("action");
  expect(kindOf(sample, "THE END")).toBe("action");
  expect(kindOf(sample, "The cat runs off")).toBe("dialogue");
});

test("a line holding one space is blank, so the name after it still counts", () => {
  const { lines } = parse(sample);
  const space = lines.findIndex((line) => line.text === " ");
  expect(lines[space]!.kind).toBe("blank");
  expect(lines[space + 1]!.kind).toBe("character");
});

test("two spaces keep a speech going, as in every Fountain app", () => {
  expect(kinds("BO\nWait.\n  \nWhat?")).toEqual(["character", "dialogue", "dialogue", "dialogue"]);
});

test("side-by-side speeches are paired", () => {
  const sides = parse(sample).lines.filter((l) => l.side).map((l) => `${l.side}: ${l.text}`);
  expect(sides).toEqual([
    "left: ROBOT 1",
    "left: Of course it was!",
    "right: ROBOT 2 ^",
    "right: Of course it was!",
  ]);
});

test("nothing she might type to be cheerful disappears or moves", () => {
  for (const line of ["!!!", "!? what", ">:(", ">.<", "#1 fan", "=)", "[[ oops", "/* oops", "~~~", "..."]) {
    expect(words(`Hello.\n\n${line}\n\nBye.`)[2], line).toBe(line);
    expect(kindOf(`Hello.\n\n${line}\n\nBye.`, line), line).toBe("action");
  }
  expect(kinds("BO\n!!!")).toEqual(["character", "dialogue"]);
});

test("forced lines are read as what their mark says, without the mark", () => {
  const text = "!INT. IS A FUNNY WORD\n\n.INSIDE A WHALE\n\n@McFly\nHi\n\n> FADE OUT.\n\n>THE END<\n\n===";
  expect(kinds(text).filter((k) => k !== "blank")).toEqual([
    "action", "scene", "character", "dialogue", "transition", "centred", "break",
  ]);
  expect(words(text)).toEqual([
    "INT. IS A FUNNY WORD", "", "INSIDE A WHALE", "", "McFly", "Hi", "", "FADE OUT.", "", "THE END", "", "===",
  ]);
  expect(charactersIn(parse(text))).toEqual([{ key: "MCFLY", name: "McFly" }]);
});

test("scene numbers in the file are used, and counting carries on after them", () => {
  const text = "INT. A\n\nINT. B #2A#\n\nINT. C\n\nINT. D #7#\n\nint. e";
  const scenes = scenesIn(parse(text));
  expect(scenes.map((s) => s.number)).toEqual(["1", "2A", "3", "7", "8"]);
  expect(scenes[1]!.heading).toBe("INT. B");
  expect(scenes[4]!.heading).toBe("INT. E");
});

test("CONT'D is worked out when a character carries on after an action", () => {
  const continues = (text: string) => parse(text).lines.filter((l) => l.cue).map((l) => !!l.continues);
  expect(continues("BO\nHi.\n\nBo sits.\n\nBO\nBye.")).toEqual([false, true]);
  expect(continues("BO\nHi.\n\nBo sits.\n\nBO (V.O.)\nBye.")).toEqual([false, true]);
  expect(continues("BO\nHi.\n\nBo sits.\n\nBO (CONT’D)\nBye.")).toEqual([false, false]);
  expect(continues("BO\nHi.\n\nMO\nHi.\n\nThey sit.\n\nBO\nBye.")).toEqual([false, false, false]);
  expect(continues("BO\nHi.\n\nBo sits.\n\nINT. SHED\n\nBO\nBye.")).toEqual([false, false]);
});

test("notes and comments are asides, and don't break what they sit in", () => {
  const text = "BO\n[[angry?]]\nHello [[or hi]] there\n\n/* INT. NOWHERE\n\nBO\nCut this */\n\nBo sits.";
  expect(kinds(text)).toEqual([
    "character", "aside", "dialogue", "blank", "aside", "aside", "aside", "aside", "blank", "action",
  ]);
  expect(words(text)[2]).toBe("Hello  there");
  expect(scenesIn(parse(text))).toEqual([]);
});

test("a first line that only looks like a title page stays in the script", () => {
  expect(kinds("CUT TO:\n\nINT. SHED")).toEqual(["transition", "blank", "scene"]);
  expect(kinds("Narrator: hello")).toEqual(["action"]);
});

test("the editor can say what an empty line is going to be", () => {
  const typed = (text: string, line: number, kind: "character" | "dialogue") =>
    parse(text, { line, kind }).lines.map((l) => l.kind);
  expect(typed("BO\n", 1, "dialogue")).toEqual(["character", "dialogue"]);
  expect(typed("Hi.\n\nb", 2, "character")).toEqual(["action", "blank", "character"]);
});

test("a note after a centred line stays in the file and off the printed page", () => {
  for (const text of ["> THE END < [[check this]]", "> THE END < /* < */", "> THE END < [[one]] [[two]]"]) {
    const [line] = parse(text).lines;
    expect(line.kind).toBe("centred");
    expect(line.text).toBe(text);
    expect(plain(wordsOf(line)).trim()).toBe("THE END");
  }
});
