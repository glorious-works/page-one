import { expect, test } from "vitest";
import { parse } from "../fountain/parse";
import { pressAction, pressCharacter, pressCutTo, pressDirection, pressTogether } from "./buttons";
import { Desk } from "./testDesk";
import { pagesOf } from "../pdf/makePdf";
import { textOf } from "../pdf/text";

/** What was typed that isn't there any more, whatever its case. Fountain's own marks may be added. */
function lost(typed: string, text: string) {
  const left = [...text.toUpperCase()];
  return [...typed.toUpperCase()].filter((c) => {
    // A mark that only says what kind of line it is goes when the line becomes another kind.
    if (/[\s()~@^>.]/.test(c)) return false;
    const at = left.indexOf(c);
    if (at >= 0) left.splice(at, 1);
    return at < 0;
  }).join("");
}

const WORDS = [
  "the cat", "ROBOT 1", "robot 1", "suddenly", "NO!!!", "what?", "🤔", "♪ la", "int. shed", "INT. SHED - DAY", "ext", "int: shed", "INT", "inside the shed", "outside: lane - night",
  "(quietly", "(loudly)", "cut to:", "THE END", "title: hello", "/* not a comment", "[[ nor a note", "#1 fan", "@me",
  "> right", "...", "===", "***", "_x_", "^", "~la", "BO (V.O.)", "it’s", "a", "I", " ", "É", "ß",
];

/** Types and presses at random, the same way each time, and gives back every letter that went in. */
function mess(seed: number) {
  let state = seed;
  const random = (n: number) => (state = (state * 48271) % 2147483647) % n;
  const desk = new Desk();
  const steps: string[] = [];
  let typed = "";
  const press = (name: string, run: (desk: Desk) => unknown) => {
    run(desk);
    steps.push(`[${name}]`);
  };
  const click = () => {
    const at = random(desk.text.length + 1);
    // Nobody can click in the middle of an emoji.
    desk.select(/^[\uDC00-\uDFFF]/.test(desk.text.slice(at)) ? at - 1 : at);
    steps.push("[click]");
  };
  for (let i = 0; i < 60; i++) {
    switch (random(16)) {
      case 0: press("Action", pressAction); break;
      case 1: press("Character", pressCharacter); break;
      case 2: press("Direction", pressDirection); break;
      case 3: press("Together", pressTogether); break;
      case 4: press("Cut to", pressCutTo); break;
      case 5: case 6: case 7: case 8: desk.type("\n"); steps.push("⏎"); break;
      case 9: desk.type("⇥"); steps.push("⇥"); break;
      case 10: desk.type("⇧"); steps.push("⇧"); break;
      case 11: click(); break;
      default: {
        const words = WORDS[random(WORDS.length)]!;
        desk.type(words);
        // Enter may put a full stop where the colon was.
        typed += words.replace(/^int:/, "int");
        steps.push(words);
      }
    }
  }
  return { desk, typed, steps };
}

test("no letter is ever lost, on the page or in print, whatever is typed and pressed", () => {
  for (let seed = 1; seed <= 400; seed++) {
    const { desk, typed, steps } = mess(seed);
    const session = `seed ${seed}: ${steps.join(" ")}\n---\n${desk.text}\n---`;
    expect(lost(typed, desk.text), session).toBe("");
    // And nothing has slipped out of sight, onto the title page or into a comment.
    const { bodyLine } = parse(desk.text);
    expect(bodyLine, session).toBe(0);
    // Unless a whole Fountain comment has come together by accident, it's all printed, apart from
    // the marks that style words or end a page.
    if (!/\/\*[^]*\*\//.test(desk.text)) {
      const printed = pagesOf(desk.text).flatMap((page) => page.lines.map((line) => textOf(line.glyphs)));
      expect(lost(typed.replace(/[*_=]/g, ""), printed.join("")), `printing ${session}`).toBe("");
    }
    while (desk.undo());
    expect(desk.text, `undoing seed ${seed}`).toBe("");
  }
});

// The random words above leave these out, because they are the exceptions: marks that Fountain
// itself gives a meaning to. They stay in the script, but not all of them print.
test("only Fountain's own marks are kept out of the print", () => {
  const typed = (words: string) => {
    const desk = new Desk();
    desk.type(words);
    return [desk.text, pagesOf(desk.text).flatMap((page) => page.lines.map((line) => textOf(line.glyphs))).join("")];
  };
  expect(typed("!wow")).toEqual(["!wow", "wow"]);
  expect(typed("# hello")).toEqual(["# hello", ""]);
  expect(typed("= hello")).toEqual(["= hello", ""]);
  for (const words of ["!!! wow", "#1 fan", "=3 cats", "@me", ">:(", "2 * 3 * 4"]) expect(typed(words)).toEqual([words, words]);
});

test("a forced action mark goes when the line becomes a name, and undo brings it back", () => {
  const desk = new Desk();
  desk.type("!wow");
  pressCharacter(desk);
  expect(desk.text).toBe("WOW");
  desk.undo();
  expect(desk.text).toBe("!wow");
});

test("breaking a line in the middle of its punctuation doesn't hide any", () => {
  const broken = (text: string, key: string) => new Desk(text).type(key).toString();
  expect(broken("NO!!|!suddenly", "\n")).toBe("NO!!!\n\n|suddenly");
  expect(broken("BO\nNo|!Stop", "⇧")).toBe("BO\nNo!\n|Stop");
  expect(broken("The end|.Or not", "\n")).toBe("The end.\n\n|Or not");
  expect(broken("NO|!!! wow", "\n")).toBe("NO\n\n|!!! wow");
});
