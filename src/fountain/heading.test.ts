import { expect, test } from "vitest";
import { likelySide, likelyTimes, placesIn, readHeading, writeHeading } from "./heading";
import { parse } from "./parse";

test.each([
  ["INT. KITCHEN - DAY", ["INT", "KITCHEN", "DAY"]],
  ["INT.KITCHEN.DAY", ["INT", "KITCHEN", "DAY"]],
  ["INT. HALLWAY. DAY", ["INT", "HALLWAY", "DAY"]],
  ["EXT. SEMI-DETACHED HOUSE", ["EXT", "SEMI-DETACHED HOUSE", ""]],
  ["EXT. SPACE - 3000 YEARS LATER", ["EXT", "SPACE", "3000 YEARS LATER"]],
  ["INT./EXT. CAR - MOVING - NIGHT", ["INT/EXT", "CAR - MOVING", "NIGHT"]],
  ["INT KITCHEN NIGHT", ["INT", "KITCHEN", "NIGHT"]],
  ["EXT BEACH AT NIGHT", ["EXT", "BEACH", "NIGHT"]],
  ["INT. KITCHEN THE NEXT DAY", ["INT", "KITCHEN", "THE NEXT DAY"]],
  ["INT. KITCHEN (NIGHT)", ["INT", "KITCHEN", "NIGHT"]],
  ["INT - KITCHEN - DAY", ["INT", "KITCHEN", "DAY"]],
  ["INT. KITCHEN - DAY - LATER", ["INT", "KITCHEN", "DAY - LATER"]],
  ["INT. KITCHEN - ", ["INT", "KITCHEN", ""]],
  ["EST. CITY - DAWN", ["EXT", "CITY", "DAWN"]],
  ["EXT. THE LONG NIGHT", ["EXT", "THE LONG NIGHT", ""]],
  ["INT. DAY ROOM", ["INT", "DAY ROOM", ""]],
  ["EXT. ST. MARY'S - NIGHT", ["EXT", "ST. MARY'S", "NIGHT"]],
  [".INSIDE A WHALE", ["INT", "INSIDE A WHALE", ""]],
])("%s", (text, [side, place, when]) => {
  expect(readHeading(text)).toEqual({ side, place, when });
});

test("writes a heading the way the button promises", () => {
  expect(writeHeading({ side: "INT", place: " the  kitchen ", when: "day" })).toBe("INT. THE KITCHEN - DAY");
  expect(writeHeading({ side: "INT/EXT", place: "car", when: "" })).toBe("INT./EXT. CAR");
});

test("inside or outside follows the place: as it was before, or what kind of place it is", () => {
  const known = placesIn(parse("EXT. THE CAVE - DAY\n\nINT. GARDEN - DAY\n\n"));
  for (const [place, side] of [
    ["cave", "EXT"],
    ["the garden", "INT"],
    ["the beach", "EXT"],
    ["edge of the forest", "EXT"],
    ["garden shed", undefined],
    ["beach house", undefined],
    ["kitchen", undefined],
    ["", undefined],
  ] as const) expect([place, likelySide(place, known)]).toEqual([place, side]);
});

test("the likeliest time is the one before, whatever has happened since", () => {
  const times = (text: string, line?: number) => likelyTimes(parse(text), line).filter(({ common }) => common).map(({ time }) => time);
  expect(times("")).toEqual(["DAY", "NIGHT", "MORNING", "AFTERNOON", "EVENING"]);
  const script = "INT. SHED - MIDNIGHT\n\nEXT. LANE - LATER\n\nINT. ATTIC\n\nINT. CAVE - DAY\n";
  expect(times(script, 4)).toEqual(["MIDNIGHT", "DAY", "NIGHT", "MORNING", "AFTERNOON", "EVENING", "LATER", "CONTINUOUS"]);
  expect(times(script, 0)[0]).toBe("DAY");
});
