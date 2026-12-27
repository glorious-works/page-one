import { matchList, type Entry, type List } from "../fountain/lists";
import type { Script } from "../fountain/parse";
import { h } from "./dom";

/** What a page about the cast, or about the locations, says. */
export interface ListWords {
  intro: string;
  empty: string;
  gone: string;
  ask: string;
  about: string;
  by: string;
}

export interface ListActions {
  edit(name: string, details: Partial<Pick<Entry, "about" | "by">>): void;
  move(from: string, to: string): void;
  drop(name: string): void;
}

interface Card {
  element: HTMLElement;
  note: HTMLElement;
  about: HTMLTextAreaElement;
  by: HTMLTextAreaElement;
}

/** Everyone in the script, or everywhere, each with two boxes to say more about them. */
export function createListPage(options: {
  list: List;
  words: ListWords;
  /** What the script has now, with a few words about each if there's something to say. */
  find: (script: Script) => { key: string; name: string; note?: string }[];
  actions: ListActions;
}) {
  const { list: kind, words, find, actions } = options;
  const id = kind.title.toLowerCase();
  const cards = new Map<string, Card>();
  let goneShown = "";
  const list = h("ul", { class: "cast-list" });
  const empty = h("p", { class: "cast-empty" }, words.empty);
  const goneList = h("ul", { class: "cast-list" });
  const gone = h(
    "section",
    { class: "gone", "aria-labelledby": `${id}-gone` },
    h("h2", { id: `${id}-gone`, class: "home-title" }, "Not in the script now"),
    h("p", {}, words.gone),
    goneList,
  );
  const element = h(
    "main",
    { class: "cast", "aria-label": kind.title },
    h("h1", { class: "cast-title" }, kind.title, h("span", { class: "stop" }, ".")),
    h("p", { class: "cast-intro" }, words.intro),
    empty,
    list,
    gone,
  );

  function cardFor(name: string): Card {
    const box = (field: "about" | "by", label: string) => {
      const input: HTMLTextAreaElement = h("textarea", {
        class: "box",
        rows: 1,
        autocomplete: "off",
        spellcheck: field === "about" ? "true" : "false",
        "aria-label": `${name}: ${label}`,
        on: {
          input: () => {
            // It's kept on one line of the file, so a pasted line break becomes a space.
            if (input.value.includes("\n")) input.value = input.value.replace(/\s*\n\s*/g, " ");
            actions.edit(name, { [field]: input.value });
          },
          keydown: (event) => {
            if (event.key !== "Enter" || event.isComposing) return;
            event.preventDefault();
            const boxes = [...element.querySelectorAll("textarea")];
            boxes[boxes.indexOf(input) + 1]?.focus();
          },
        },
      });
      return input;
    };
    const about = box("about", words.about);
    const by = box("by", words.by);
    const note = h("p", { class: "part-note" });
    const field = (label: string, input: HTMLElement) =>
      h("label", { class: "cast-field" }, h("span", {}, label), input);
    return {
      element: h(
        "li",
        { class: "part" },
        h("div", { class: "part-name" }, h("h2", {}, name), note),
        h("div", { class: "part-body" }, field(words.about, about), field(words.by, by)),
      ),
      note,
      about,
      by,
    };
  }

  function goneCard({ name, about, by, other }: Entry, unfilled: string[]) {
    return h(
      "li",
      { class: "part is-gone" },
      h("h3", { class: "part-name" }, name),
      h(
        "div",
        { class: "part-body" },
        about && h("p", {}, about),
        by && h("p", {}, `${words.by} ${by}`),
        ...other.map((line) => h("p", {}, line)),
        unfilled.length > 0 && h("p", { class: "part-ask" }, words.ask),
        h(
          "div",
          { class: "places" },
          ...unfilled.map((to) =>
            h("button", { type: "button", class: "chip", on: { click: () => actions.move(name, to) } }, to),
          ),
        ),
        h("button", { type: "button", class: "take-remove", on: { click: () => actions.drop(name) } }, "Remove"),
      ),
    );
  }

  return {
    element,
    update(script: Script, entries: readonly Entry[]) {
      const found = find(script);
      const { now, gone: left } = matchList(kind, found, entries);
      // Cards are kept from one change to the next, so the one she is typing in stays put.
      const wanted = now.map(({ name, about, by }, i) => {
        let card = cards.get(name);
        if (!card) cards.set(name, (card = cardFor(name)));
        if (card.about.value !== about) card.about.value = about;
        if (card.by.value !== by) card.by.value = by;
        card.note.textContent = found[i]!.note ?? "";
        return card.element;
      });
      if (wanted.length !== list.children.length || wanted.some((each, i) => list.children[i] !== each)) {
        list.replaceChildren(...wanted);
      }
      empty.hidden = wanted.length > 0;
      const unfilled = now.filter(({ about, by }) => !about && !by).map(({ name }) => name);
      gone.hidden = left.length === 0;
      // Only when something is different, or a button could go from under her finger mid-press.
      const goneNow = JSON.stringify([left, unfilled]);
      if (goneNow === goneShown) return;
      goneShown = goneNow;
      goneList.replaceChildren(...left.map((entry) => goneCard(entry, unfilled)));
    },
    /** Puts the cursor in the first box that's still empty. */
    focus() {
      const boxes = [...list.querySelectorAll("textarea")];
      (boxes.find((box) => !box.value) ?? boxes[0])?.focus();
    },
  };
}
