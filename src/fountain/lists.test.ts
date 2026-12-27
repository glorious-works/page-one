import { expect, test } from "vitest";
import { readEntries, setEntries } from "./front";
import { placesIn } from "./heading";
import { CAST, dropEntry, editEntry, LOCATIONS, matchList, moveEntry, type Entry } from "./lists";
import { charactersIn, parse } from "./parse";

const script = "Title: A Play\n\nINT. SHED - DAY\n\nBO\nHi.\n\nROBOT  2\nBeep.\n";
const change = (text: string, how: (entries: Entry[]) => Entry[]) => {
  const { from, to, insert } = setEntries(CAST, text, how(readEntries(CAST, text)));
  return text.slice(0, from) + insert + text.slice(to);
};
const castIn = (text: string) => matchList(CAST, charactersIn(parse(text)), readEntries(CAST, text));

test("everyone in the script is listed, with what has been typed about them", () => {
  const filled = change(script, (entries) => editEntry(CAST, entries, "ROBOT 2", { by: "A Friend" }));
  expect(castIn(filled)).toEqual({
    now: [
      { name: "BO", about: "", by: "" },
      { name: "ROBOT 2", about: "", by: "A Friend" },
    ],
    gone: [],
  });
});

test("filling in the cast changes nothing else in the file, and clearing it puts the file back", () => {
  let text = change(script, (entries) => editEntry(CAST, entries, "BO", { about: "An inventor */ of sorts" }));
  expect(text).toBe(script.replace("INT.", "/* Cast\n\nBO\nWho are they: An inventor *\\/ of sorts\n\n*/\n\nINT."));
  expect(castIn(text).now[0]!.about).toBe("An inventor */ of sorts");
  expect(charactersIn(parse(text)).map(({ name }) => name)).toEqual(["BO", "ROBOT 2"]);
  text = change(text, (entries) => editEntry(CAST, entries, "BO", { about: "" }));
  expect(text).toBe(script);
});

test("renaming or removing a character keeps their details until she says", () => {
  const filled = change(script, (entries) => editEntry(CAST, entries, "BO", { about: "An inventor", by: "A Friend" }));
  const renamed = filled.replace("BO\nHi", "BOBBY\nHi");
  expect(castIn(renamed).now[0]).toEqual({ name: "BOBBY", about: "", by: "" });
  expect(castIn(renamed).gone.map(({ name, about }) => [name, about])).toEqual([["BO", "An inventor"]]);

  const moved = change(renamed, (entries) => moveEntry(CAST, entries, "BO", "BOBBY"));
  expect(castIn(moved).now[0]).toEqual({ name: "BOBBY", about: "An inventor", by: "A Friend" });
  expect(castIn(moved).gone).toEqual([]);

  const dropped = change(renamed, (entries) => dropEntry(CAST, entries, "BO"));
  expect(dropped).toBe(script.replace("BO\nHi", "BOBBY\nHi"));
});

test("details never land on top of somebody else's", () => {
  const entries = editEntry(CAST, editEntry(CAST, [], "BO", { about: "One" }), "MO", { about: "Two" });
  expect(moveEntry(CAST, entries, "BO", "MO")).toEqual(entries);
});

test("places are listed once each, however they're written, with details of their own", () => {
  const scenes = "INT. THE SHED - DAY\n\nBo hides.\n\nEXT.GARDEN.DAY\n\nRain.\n\nINT. SHED NIGHT\n\nEXT. SHED - LATER\n\nBO\nHi.\n";
  const put = (text: string, how: (entries: Entry[]) => Entry[]) => {
    const { from, to, insert } = setEntries(LOCATIONS, text, how(readEntries(LOCATIONS, text)));
    return text.slice(0, from) + insert + text.slice(to);
  };
  const read = (text: string) => matchList(LOCATIONS, placesIn(parse(text)), readEntries(LOCATIONS, text));
  expect(placesIn(parse(scenes))).toEqual([
    { key: "SHED", name: "THE SHED", sides: ["INT", "INT", "EXT"], scenes: ["1", "3", "4"], last: 3 },
    { key: "GARDEN", name: "GARDEN", sides: ["EXT"], scenes: ["2"], last: 1 },
  ]);

  const withPlaces = put(scenes, (entries) => editEntry(LOCATIONS, entries, "THE SHED", { about: "Dusty", by: "Our shed" }));
  expect(withPlaces).toBe(`/* Locations\n\nTHE SHED\nWhat is it like: Dusty\nFilmed at: Our shed\n\n*/\n\n${scenes}`);
  // The first THE goes, and the details stay with the shed.
  expect(read(withPlaces.replace("INT. THE SHED", "INT. SHED")).now[0]).toEqual({ name: "SHED", about: "Dusty", by: "Our shed" });

  // Both lists sit at the front in either order, out of the script, and neither disturbs the other.
  const both = change(withPlaces, (entries) => editEntry(CAST, entries, "BO", { by: "A Friend" }));
  const { lines, bodyLine } = parse(both);
  expect(lines[bodyLine]!.text).toBe("INT. THE SHED - DAY");
  expect(castIn(both).now[0]!.by).toBe("A Friend");
  expect(read(both).now[0]!.by).toBe("Our shed");
  const cleared = change(both, (entries) => editEntry(CAST, entries, "BO", { by: "" }));
  expect(cleared).toBe(withPlaces);
  expect(put(cleared, (entries) => dropEntry(LOCATIONS, entries, "SHED"))).toBe(scenes);
});
