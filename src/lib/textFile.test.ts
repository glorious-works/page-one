import { readdirSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { parse } from "../fountain/parse";
import { decodeFile, encodeFile } from "./textFile";

const FIXTURES = new URL("../fixtures/", import.meta.url);
const bytes = (text: string) => new TextEncoder().encode(text);

test.each(readdirSync(FIXTURES))("%s is the same after being read and written", (name) => {
  const original = readFileSync(new URL(name, FIXTURES), "utf8");
  const { text, style } = decodeFile(bytes(original));
  expect(parse(text).lines.map((line) => line.text).join("\n")).toBe(text);
  expect(encodeFile(text, style)).toBe(original);
});

test.each(["a\r\nb\r\n", "a\rb", "\uFEFFa\nb", "a\r\nb\nc\rd", "", "\n\n", "é 🤔 ♪"])(
  "line endings and odd starts are kept: %j",
  (original) => {
    const { text, style } = decodeFile(bytes(original));
    expect(encodeFile(text, style)).toBe(original);
  },
);

test("an old Windows file is read as it was written", () => {
  expect(decodeFile(new Uint8Array([0x93, 0x48, 0x69, 0x94])).text).toBe("“Hi”");
});
