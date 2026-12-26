import { describe, expect, test } from "vitest";
import {
  pressAction,
  pressCharacter,
  pressCutTo,
  pressDirection,
  pressTogether,
  toggleExtension,
  writeScene,
} from "./buttons";
import { Desk } from "./testDesk";

const press = {
  action: pressAction,
  character: pressCharacter,
  direction: pressDirection,
  together: pressTogether,
  cutTo: pressCutTo,
};
const after = (text: string, button: keyof typeof press) => {
  const desk = new Desk(text);
  press[button](desk);
  return desk.toString();
};

test("a scene made with only the buttons, never pressing Enter, is correct Fountain", () => {
  const desk = new Desk();
  writeScene(desk, "INT. KITCHEN - DAY");
  desk.type("Two robots look at a biscuit");
  pressCharacter(desk);
  desk.type("robot 1");
  toggleExtension(desk, "O.S.");
  pressDirection(desk);
  desk.type("gasping");
  desk.type("\n");
  desk.type("It’s mine");
  pressTogether(desk);
  desk.type("robot 2\n");
  desk.type("It’s mine");
  pressAction(desk);
  desk.type("They stare");
  pressCutTo(desk);
  writeScene(desk, "EXT. GARDEN - NIGHT");
  expect(desk.toString()).toBe(
    "INT. KITCHEN - DAY\n\nTwo robots look at a biscuit\n\nROBOT 1 (O.S.)\n(gasping)\nIt’s mine\n\nROBOT 2 ^\nIt’s mine\n\nThey stare\n\nCUT TO:\n\nEXT. GARDEN - NIGHT\n\n|",
  );
});

describe("Action", () => {
  test.each([
    ["fixes action typed straight under a speech", "BO\nNO!!!\nThe cat runs off|\n\nTHE END", "BO\nNO!!!\n\nThe cat runs off|\n\nTHE END"],
    ["starts a new line after a speech", "BO\nNO!!!|", "BO\nNO!!!\n\n|"],
    ["starts a new line after an action", "Bo sits.|\n\nMo sits.", "Bo sits.\n\n|\n\nMo sits."],
    ["changes the line she's in the middle of", "BO\nBo |sits.", "BO\n\nBo sits.|"],
    ["turns a heading into words", "INT|. MEANS INSIDE", "!INT. MEANS INSIDE|"],
    ["takes the brackets off a direction", "BO\n(Bo |sits.)", "BO\n\nBo sits.|"],
  ])("%s", (_, before, expected) => {
    expect(after(before, "action")).toBe(expected);
  });

  test("gives back the words as she typed them", () => {
    const desk = new Desk("The cat |runs off");
    pressCharacter(desk);
    expect(desk.toString()).toBe("THE CAT RUNS OFF|");
    pressAction(desk);
    expect(desk.toString()).toBe("The cat runs off|");
    const typed = new Desk().type("⇥Suddenly it rains");
    expect(typed.text).toBe("SUDDENLY IT RAINS");
    pressAction(typed);
    expect(typed.text).toBe("Suddenly it rains");
  });
});

describe("Character", () => {
  test.each([
    ["starts a name after an action", "The robot sits down|", "The robot sits down\n\n|"],
    ["starts a name after a speech", "BO\nHi.|\n\nMO\nHi.", "BO\nHi.\n\n|\n\nMO\nHi."],
    ["turns a single word into a name", "robot 2|", "ROBOT 2|"],
    ["turns a known name typed under a speech into a name", "BO\nHi.\nbo|", "BO\nHi.\n\nBO|"],
    ["changes the line she's in the middle of", "old |man", "OLD MAN|"],
  ])("%s", (_, before, expected) => {
    const desk = new Desk(before);
    pressCharacter(desk);
    expect([desk.toString(), desk.kind]).toEqual([expected, "character"]);
  });
});

describe("Direction", () => {
  test.each([
    ["goes under the name", "BO|\nHi.", "BO\n(|)\nHi."],
    ["goes above the speech", "BO\nHi.|", "BO\n(|)\nHi."],
    ["finds the one already there", "BO\n(softly)\nHi.|", "BO\n(softly|)\nHi."],
  ])("%s", (_, before, expected) => {
    expect(after(before, "direction")).toBe(expected);
  });

  test("says what it needs when nobody is talking", () => {
    const desk = new Desk("Bo sits.|");
    expect(pressDirection(desk)).toMatch(/Press Character first/);
    expect(desk.toString()).toBe("Bo sits.|");
  });
});

describe("Together", () => {
  test.each([
    ["pairs a speech with the one above", "BO\nHi.\n\nMO\nHi.|", "BO\nHi.\n\nMO ^\nHi.|"],
    ["pairs a speech with the one below", "BO\nHi.|\n\nMO\nHi.", "BO\nHi.|\n\nMO ^\nHi."],
    ["takes a pair apart", "BO\nHi.\n\nMO ^\nHi.|", "BO\nHi.\n\nMO\nHi.|"],
    ["starts the second speech", "BO\nHi.|", "BO\nHi.\n\n| ^"],
  ])("%s", (_, before, expected) => {
    expect(after(before, "together")).toBe(expected);
  });
});

test("Voice-over and Off screen swap, come off again, and leave CONT'D alone", () => {
  const desk = new Desk("BO (CONT'D)|\nHi.");
  toggleExtension(desk, "V.O.");
  expect(desk.text).toBe("BO (V.O.) (CONT'D)\nHi.");
  toggleExtension(desk, "O.S.");
  expect(desk.text).toBe("BO (O.S.) (CONT'D)\nHi.");
  toggleExtension(desk, "O.S.");
  expect(desk.text).toBe("BO (CONT'D)\nHi.");
});

test("Scene changes the heading she's on, keeping its number, and turns a line into one", () => {
  const desk = new Desk("INT. SHED| #4#\n\nHi.");
  writeScene(desk, "EXT. SHED - DAY");
  expect(desk.text).toBe("EXT. SHED - DAY #4#\n\nHi.");
  const line = new Desk("Hi.\n\nthe |shed\n\nBye.");
  writeScene(line, "INT. THE SHED");
  expect(line.toString()).toBe("Hi.\n\nINT. THE SHED\n\n|\n\nBye.");
});
