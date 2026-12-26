import { expect, test } from "vitest";
import { castOf, dropFromCast, editCast, moveCast, type CastEntry } from "./cast";
import { readCastList, setCastList } from "./front";
import { charactersIn, parse } from "./parse";

const script = "Title: A Play\n\nINT. SHED - DAY\n\nBO\nHi.\n\nROBOT  2\nBeep.\n";
const change = (text: string, how: (entries: CastEntry[]) => CastEntry[]) => {
  const { from, to, insert } = setCastList(text, how(readCastList(text)));
  return text.slice(0, from) + insert + text.slice(to);
};
const castIn = (text: string) => castOf(charactersIn(parse(text)), readCastList(text));

test("everyone in the script is listed, with what has been typed about them", () => {
  const filled = change(script, (entries) => editCast(entries, "ROBOT 2", { playedBy: "A Friend" }));
  expect(castIn(filled)).toEqual({
    cast: [
      { name: "BO", who: "", playedBy: "" },
      { name: "ROBOT 2", who: "", playedBy: "A Friend" },
    ],
    gone: [],
  });
});

test("filling in the cast changes nothing else in the file, and clearing it puts the file back", () => {
  let text = change(script, (entries) => editCast(entries, "BO", { who: "An inventor */ of sorts" }));
  expect(text).toBe(script.replace("INT.", "/* Cast\n\nBO\nWho are they: An inventor *\\/ of sorts\n\n*/\n\nINT."));
  expect(castIn(text).cast[0]!.who).toBe("An inventor */ of sorts");
  expect(charactersIn(parse(text)).map(({ name }) => name)).toEqual(["BO", "ROBOT 2"]);
  text = change(text, (entries) => editCast(entries, "BO", { who: "" }));
  expect(text).toBe(script);
});

test("renaming or removing a character keeps their details until she says", () => {
  const filled = change(script, (entries) => editCast(entries, "BO", { who: "An inventor", playedBy: "A Friend" }));
  const renamed = filled.replace("BO\nHi", "BOBBY\nHi");
  expect(castIn(renamed).cast[0]).toEqual({ name: "BOBBY", who: "", playedBy: "" });
  expect(castIn(renamed).gone.map(({ name, who }) => [name, who])).toEqual([["BO", "An inventor"]]);

  const moved = change(renamed, (entries) => moveCast(entries, "BO", "BOBBY"));
  expect(castIn(moved).cast[0]).toEqual({ name: "BOBBY", who: "An inventor", playedBy: "A Friend" });
  expect(castIn(moved).gone).toEqual([]);

  const dropped = change(renamed, (entries) => dropFromCast(entries, "BO"));
  expect(dropped).toBe(script.replace("BO\nHi", "BOBBY\nHi"));
});

test("details never land on top of somebody else's", () => {
  const entries = editCast(editCast([], "BO", { who: "One" }), "MO", { who: "Two" });
  expect(moveCast(entries, "BO", "MO")).toEqual(entries);
});
