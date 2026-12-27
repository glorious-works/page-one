import { expect, test } from "vitest";
import { pressAction } from "./buttons";
import { headingOffers, takeHeading } from "./headingList";
import { Desk } from "./testDesk";

const SCRIPT = "INT. THE KITCHEN - NIGHT\n\nRain.\n\nEXT. GARDEN - NIGHT\n\nMore rain.\n\n|";
const typing = (keys: string, script = SCRIPT) => new Desk(script).type(keys);
const offers = (keys: string, script?: string) => headingOffers(typing(keys, script).state).map(({ label }) => label);

test("places already in the script are offered, the likelier side first", () => {
  expect(offers("ext. ")).toEqual(["GARDEN", "THE KITCHEN"]);
  expect(offers("int. ")).toEqual(["THE KITCHEN", "GARDEN"]);
  expect(offers("int. ki")).toEqual(["THE KITCHEN"]);
  expect(offers("int. the k")).toEqual(["THE KITCHEN"]);
  expect(offers("int. attic")).toEqual([]);
  expect(offers("int. ", "INT. A - DAY\n\nINT. B - DAY\n\nINT. A - DAY\n\n|")).toEqual(["A", "B"]);
  expect(offers("int. ", "|")).toEqual([]);
});

test("after where comes when, starting with the time it was before", () => {
  expect(offers("int. kitchen").slice(0, 3)).toEqual(["NIGHT", "DAY", "MORNING"]);
  expect(offers("int. attic - ")[0]).toBe("NIGHT");
  expect(offers("int. attic - d")).toEqual(["DAY", "DAWN", "DUSK"]);
  expect(offers("int. attic ni")).toEqual(["NIGHT"]);
  expect(offers("int. the da")).toEqual([]);
  expect(offers("int. attic - night")).toEqual([]);
});

test("taking what's offered finishes the heading and goes on to what happens", () => {
  const take = (desk: Desk) => (takeHeading(desk, headingOffers(desk.state)[0]!), desk);
  const added = (desk: Desk) => desk.toString().slice(SCRIPT.length - 1);
  expect(added(take(take(typing("ext. g"))))).toBe("EXT. GARDEN - NIGHT\n\n|");
  expect(added(take(typing("int. attic mor")))).toBe("INT. ATTIC - MORNING\n\n|");
  const newPlace = take(typing("inside the shed"));
  expect(headingOffers(newPlace.state, true)[0]).toEqual({ label: "NIGHT", detail: undefined, heading: "INT. THE SHED - NIGHT", isDone: true });
  expect(added(take(typing("int.attic.mor")))).toBe("INT.ATTIC.MORNING\n\n|");
});

test("a heading in her own words is offered as one, but a sentence isn't", () => {
  expect(offers("inside the shed")).toEqual(["INT. THE SHED"]);
  expect(offers("Outside: beach at night")).toEqual(["EXT. BEACH - NIGHT"]);
  expect(offers("INTERIOR KITCHEN - DAY")).toEqual(["INT. KITCHEN - DAY"]);
  for (const words of ["Outside it is raining", "Inside the box is a cat", "Outside, the wind howls.", "Inside", "The shed"]) {
    expect([words, offers(words)]).toEqual([words, []]);
  }
  const desk = typing("inside the shed");
  takeHeading(desk, headingOffers(desk.state)[0]!);
  expect(desk.kind).toBe("scene");
  desk.undo();
  expect(desk.text.endsWith("inside the shed")).toBe(true);
});

test("Enter understands a heading with the wrong mark, and never takes one for a name", () => {
  const typed = (words: string) => new Desk().type(`${words}\n`).toString();
  expect(typed("int: kitchen")).toBe("INT. KITCHEN\n\n|");
  expect(typed("INT, KITCHEN, DAY")).toBe("INT. KITCHEN, DAY\n\n|");
  expect(typed("int: straße")).toBe("INT. STRASSE\n\n|");
  for (const words of ["INT", "INTERIOR KITCHEN", "OUTSIDE THE HOUSE", "INSIDE SHED - DAY"]) expect(typed(words)).toBe(`${words}\n\n|`);
  // Somebody can still be called something like it.
  expect(typed("OUTSIDE VOICE")).toBe("OUTSIDE VOICE\n|");
  const desk = new Desk().type("int: kitchen\n").select(3);
  pressAction(desk);
  expect(desk.text.trimEnd()).toBe("int: kitchen");
});
