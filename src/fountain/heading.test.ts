import { expect, test } from "vitest";
import { readHeading, writeHeading } from "./heading";

test.each([
  ["INT. KITCHEN - DAY", ["INT", "KITCHEN", "DAY"]],
  ["INT.KITCHEN.DAY", ["INT", "KITCHEN", "DAY"]],
  ["INT. HALLWAY. DAY", ["INT", "HALLWAY", "DAY"]],
  ["EXT. SEMI-DETACHED HOUSE", ["EXT", "SEMI-DETACHED HOUSE", ""]],
  ["EXT. SPACE - 3000 YEARS LATER", ["EXT", "SPACE", "3000 YEARS LATER"]],
  ["INT./EXT. CAR - MOVING - NIGHT", ["INT/EXT", "CAR - MOVING", "NIGHT"]],
  [".INSIDE A WHALE", ["INT", "INSIDE A WHALE", ""]],
])("%s", (text, [side, place, when]) => {
  expect(readHeading(text)).toEqual({ side, place, when });
});

test("writes a heading the way the button promises", () => {
  expect(writeHeading({ side: "INT", place: " the  kitchen ", when: "day" })).toBe("INT. THE KITCHEN - DAY");
  expect(writeHeading({ side: "INT/EXT", place: "car", when: "" })).toBe("INT./EXT. CAR");
});
