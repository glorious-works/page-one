import { expect, test } from "vitest";
import { styledRuns } from "./inline";

test.each([
  ["plain words", [{ text: "plain words" }]],
  ["a *b* c", [{ text: "a " }, { text: "b", italic: true }, { text: " c" }]],
  ["**loud** and _under_", [{ text: "loud", bold: true }, { text: " and " }, { text: "under", underline: true }]],
  ["***both***", [{ text: "both", bold: true, italic: true }]],
  ["_*two*_", [{ text: "two", italic: true, underline: true }]],
  ["♪*song*♪", [{ text: "♪" }, { text: "song", italic: true }, { text: "♪" }]],
  ["5 * 3 * 2", [{ text: "5 * 3 * 2" }]],
  ["snake_case_name", [{ text: "snake_case_name" }]],
  ["*lonely", [{ text: "*lonely" }]],
  ["****", [{ text: "****" }]],
  ["\\*not italic\\*", [{ text: "*not italic*" }]],
])("%s", (text, runs) => {
  expect(styledRuns(text)).toEqual(runs);
});
