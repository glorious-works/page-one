import { expect, test } from "vitest";
import { castFor, readCast, writeCast } from "./cast";
import { parse } from "./parse";
import { readCastList, readTitlePage, setCastList, setTitlePage } from "./front";

const set = (text: string, key: "title" | "author", value: string) => {
  const { from, to, insert } = setTitlePage(text, key, value);
  return text.slice(0, from) + insert + text.slice(to);
};

test("a title page is made, changed and taken away without touching the script", () => {
  let text = "INT. SHED";
  text = set(text, "author", "Me");
  expect(text).toBe("Author: Me\n\nINT. SHED");
  text = set(text, "title", "The Shed");
  expect(text).toBe("Title: The Shed\nAuthor: Me\n\nINT. SHED");
  text = set(text, "title", "The Shed: Part 2");
  expect(readTitlePage(parse(text))).toMatchObject({ title: "The Shed: Part 2", author: "Me" });
  text = set(text, "author", "");
  expect(text).toBe("Title: The Shed: Part 2\n\nINT. SHED");
  expect(set(text, "title", "")).toBe("INT. SHED");
});

test("details from other apps stay on the title page", () => {
  const text = "Title:\n    _**BIG FISH**_\nCredit: Written by\nAuthors: A Writer\nDraft date: May\n\nHi.";
  expect(readTitlePage(parse(text))).toEqual({
    title: "BIG FISH",
    credit: "Written by",
    author: "A Writer",
    other: ["Draft date: May"],
  });
  expect(set(text, "author", "Me")).toBe(text.replace("A Writer", "Me"));
});

test("the cast list survives being written into a comment and read back", () => {
  const cast = [
    { name: "ROBOT 1", who: "Likes biscuits: all of them */ really /*", playedBy: "Someone", other: [] },
    { name: "THE CAT", who: "", playedBy: "Someone else \\*/ ", other: ["made by hand"] },
  ];
  const comment = writeCast(cast);
  expect(comment.indexOf("*/")).toBe(comment.length - 2);
  expect(readCast(comment)).toEqual(cast);
  expect(castFor(cast, "robot  1")).toBe(cast[0]);

  const { lines, bodyLine } = parse(`Title: X\n\n${comment}\n\nINT. SHED`);
  expect(lines[bodyLine]).toMatchObject({ text: "INT. SHED", kind: "scene" });
  expect(lines.filter((l) => l.kind === "cast")).not.toHaveLength(0);
  expect(writeCast([{ name: "BO", who: "", playedBy: "", other: [] }])).toBe("");
});

test("the cast list goes after the title page, and leaves no trace when it's emptied", () => {
  const put = (text: string, entries: Parameters<typeof setCastList>[1]) => {
    const { from, to, insert } = setCastList(text, entries);
    return text.slice(0, from) + insert + text.slice(to);
  };
  const cast = [{ name: "BO", who: "a baker", playedBy: "", other: [] }];
  for (const script of ["Title: X\n\nBO\nHi.", "BO\nHi.", ""]) {
    const withCast = put(script, cast);
    expect(readCastList(withCast)).toEqual(cast);
    expect(parse(withCast).lines.slice(parse(withCast).bodyLine).map((l) => l.text)).toEqual(
      parse(script).lines.slice(parse(script).bodyLine).map((l) => l.text),
    );
    expect(put(withCast, [])).toBe(script);
  }
});
