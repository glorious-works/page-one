import { describe, expect, test } from "vitest";
import { Desk } from "./testDesk";

const after = (text: string, keys: string) => new Desk(text).type(keys).toString();

test("a scene typed with only letters and Enter is correct Fountain", () => {
  const desk = new Desk().type(
    "int. kitchen - day\nA robot looks at a biscuit.\nROBOT\nIs it mine?\nIt eats the biscuit.\nrobot\nYes.\next. garden - night\n",
  );
  expect(desk.toString()).toBe(
    "INT. KITCHEN - DAY\n\nA robot looks at a biscuit.\n\nROBOT\nIs it mine?\n\nIt eats the biscuit.\n\nROBOT\nYes.\n\nEXT. GARDEN - NIGHT\n\n|",
  );
});

describe("Enter goes on to what comes next", () => {
  test.each([
    ["heading to action", "INT. SHED|", "INT. SHED\n\n|"],
    ["action to a new line", "Bo sits.|", "Bo sits.\n\n|"],
    ["character to dialogue", "Hi.\n\nBO|\n", "Hi.\n\nBO\n|\n"],
    ["character to the dialogue already there", "BO|\nHello.", "BO\nHello.|"],
    ["direction to dialogue", "BO\n(quietly)|", "BO\n(quietly)\n|"],
    ["direction, closing its bracket", "BO\n(quietly|", "BO\n(quietly)\n|"],
    ["dialogue to a new line", "BO\nHello.|", "BO\nHello.\n\n|"],
    ["between two lines", "One.|\n\nTwo.", "One.\n\n|\n\nTwo."],
    ["the middle of a line", "One. |Two.", "One. \n\n|Two."],
    ["room above a heading", "One.\n\n|INT. SHED", "One.\n\n\n\n|INT. SHED"],
    ["the end of a file", "THE END|\n", "THE END\n\n|"],
    ["an empty line", "One.\n\n|", "One.\n\n\n|"],
    ["a name with a hidden mark", "BO\nHi.\n\nMO| ^\nHi.", "BO\nHi.\n\nMO ^\nHi.|"],
  ])("%s", (_, before, expected) => {
    expect(after(before, "\n")).toBe(expected);
  });
});

test("capitals that nobody says stay as action", () => {
  expect(after("|", "BANG!\nTHE END\n")).toBe("BANG!\n\nTHE END\n\n|");
  expect(after("|", "BO\nHi.\nWhat happens to BO\n")).toBe("BO\nHi.\n\nWhat happens to BO\n\n|");
});

test("Enter twice after a name goes back to being ready for anything", () => {
  expect(after("|", "BO\n\nBo leaves.")).toBe("BO\n\nBo leaves.|");
});

test("Shift+Enter stays in the same speech, and an unused line is tidied away", () => {
  expect(after("|", "BO\nOne⇧Two\nThree")).toBe("BO\nOne\nTwo\n\nThree|");
  const desk = new Desk("BO\nOne|\nTwo").type("⇧");
  expect(desk.kind).toBe("dialogue");
  expect(desk.select(0).text).toBe("BO\nOne\nTwo");
});

test("Tab starts a name on an empty line, and a direction in an empty speech", () => {
  expect(after("|", "Hi.\n⇥the cat\nmiaow")).toBe("Hi.\n\nTHE CAT\nmiaow|");
  expect(after("|", "⇥bo\n⇥softly\nhi")).toBe("BO\n(softly)\nhi|");
  expect(after("Hi.\n|\n", "⇥bo\nhey")).toContain("Hi.\n\nBO\nhey|");
});

test("Backspace takes away what Enter did", () => {
  expect(after("One.|", "\n⌫")).toBe("One.|");
  expect(after("One.|\n\nTwo.", "\n⌫")).toBe("One.|\n\nTwo.");
  expect(after("One.|", "\n\n\n⌫⌫⌫")).toBe("One.|");
  expect(after("One.\n\n|Two.", "⌫")).toBe("One.|Two.");
  expect(after("One.\n\n|INT. SHED", "\n⌫")).toBe("One.\n\n|INT. SHED");
  const desk = new Desk().type("⇥bo\n⌫");
  expect([desk.toString(), desk.kind]).toEqual(["BO|", "character"]);
});

test("Delete joins and tidies from the other side", () => {
  expect(after("One.|\n\nTwo.", "⌦")).toBe("One.|Two.");
  expect(after("One.|\n\n\n\nTwo.", "⌦")).toBe("One.|\n\nTwo.");
  expect(after("One.\n\n|\n\nTwo.", "⌦")).toBe("One.\n\n|Two.");
});

test("typing on a line that touches others spaces it from them", () => {
  expect(after("THE END\n|", "x")).toBe("THE END\n\nx|");
  expect(after("One.\n\n|\nBO\nHi.", "x")).toBe("One.\n\nx|\n\nBO\nHi.");
});

test("words that only begin like a heading are left alone", () => {
  expect(after("|", "interesting. The exterior is nice")).toBe("interesting. The exterior is nice|");
  expect(after("BO\nHi|", " int. joke")).toBe("BO\nHi int. joke|");
});

test("the cursor never lands on the title page, a gap or a hidden mark", () => {
  const text = "Title: X\n\nOne.\n\nMO ^\nHi.";
  const desk = new Desk(text.replace("One", "|One"));
  expect(desk.select(0).toString()).toBe("Title: X\n\n|One.\n\nMO ^\nHi.");
  expect(desk.select(15).toString()).toContain("One.\n\n|MO ^");
  expect(desk.select(15).toString()).toContain("One.|\n\nMO ^");
  expect(desk.select(20).toString()).toContain("MO| ^");
  desk.select(0, text.length).type("⌫");
  expect(desk.toString()).toBe("Title: X\n\n|");
  expect(desk.type("⌫⌫y").toString()).toBe("Title: X\n\ny|");
});

test("a first line that looks like a title page stays where she typed it", () => {
  expect(after("|", "Title: hello")).toBe("\nTitle: hello|");
});

test("undo and redo go back and forward through layout as well as words", () => {
  const desk = new Desk().type("int. shed\n");
  while (desk.undo());
  expect(desk.text).toBe("");
  while (desk.redo());
  expect(desk.text).toBe("INT. SHED\n\n");
});

test("cut to: typed by hand is laid out like the button's, and one undo gives it back", () => {
  const desk = new Desk("The end of a scene.\n\n|").type("cut to:\n");
  expect(desk.toString()).toBe("The end of a scene.\n\nCUT TO:\n\n|");
  desk.undo();
  expect(desk.text).toContain("cut to:");
  expect(new Desk().type("she talks to:\n").text).toContain("she talks to:");
});
