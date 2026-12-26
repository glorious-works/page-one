import { castOf, type CastEntry } from "../fountain/cast";
import { charactersIn, type Script } from "../fountain/parse";
import { h } from "./dom";

export interface CastActions {
  edit(name: string, details: Partial<Pick<CastEntry, "who" | "playedBy">>): void;
  move(from: string, to: string): void;
  drop(name: string): void;
}

interface Card {
  element: HTMLElement;
  who: HTMLTextAreaElement;
  playedBy: HTMLTextAreaElement;
}

/** Everyone in the script, with who they are and who plays them. */
export function createCastPage(actions: CastActions) {
  const cards = new Map<string, Card>();
  let goneShown = "";
  const list = h("ul", { class: "cast-list" });
  const empty = h(
    "p",
    { class: "cast-empty" },
    "Nobody is talking yet. Give somebody something to say in the script and they turn up here.",
  );
  const goneList = h("ul", { class: "cast-list" });
  const gone = h(
    "section",
    { class: "gone", "aria-labelledby": "gone-title" },
    h("h2", { id: "gone-title", class: "home-title" }, "Not in the script now"),
    h("p", {}, "If somebody has a new name, say who they are now and their details move across."),
    goneList,
  );
  const element = h(
    "main",
    { class: "cast" },
    h("h1", { class: "cast-title" }, "Cast", h("span", { class: "stop" }, ".")),
    h("p", { class: "cast-intro" }, "Who’s in it, and who plays them. This goes in the PDF after the title page."),
    empty,
    list,
    gone,
  );

  function cardFor(name: string): Card {
    const box = (field: "who" | "playedBy", label: string) => {
      const input: HTMLTextAreaElement = h("textarea", {
        class: "box",
        rows: 1,
        autocomplete: "off",
        spellcheck: field === "who" ? "true" : "false",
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
    const who = box("who", "Who are they?");
    const playedBy = box("playedBy", "Played by");
    const field = (label: string, input: HTMLElement) =>
      h("label", { class: "cast-field" }, h("span", {}, label), input);
    return {
      element: h(
        "li",
        { class: "part" },
        h("h2", { class: "part-name" }, name),
        h("div", { class: "part-body" }, field("Who are they?", who), field("Played by", playedBy)),
      ),
      who,
      playedBy,
    };
  }

  function goneCard({ name, who, playedBy, other }: CastEntry, unfilled: string[]) {
    return h(
      "li",
      { class: "part is-gone" },
      h("h3", { class: "part-name" }, name),
      h(
        "div",
        { class: "part-body" },
        who && h("p", {}, who),
        playedBy && h("p", {}, `Played by ${playedBy}`),
        ...other.map((line) => h("p", {}, line)),
        unfilled.length > 0 && h("p", { class: "part-ask" }, "Who are they now?"),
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
    update(script: Script, entries: readonly CastEntry[]) {
      const now = castOf(charactersIn(script), entries);
      // Cards are kept from one change to the next, so the one she is typing in stays put.
      const wanted = now.cast.map(({ name, who, playedBy }) => {
        let card = cards.get(name);
        if (!card) cards.set(name, (card = cardFor(name)));
        if (card.who.value !== who) card.who.value = who;
        if (card.playedBy.value !== playedBy) card.playedBy.value = playedBy;
        return card.element;
      });
      if (wanted.length !== list.children.length || wanted.some((each, i) => list.children[i] !== each)) {
        list.replaceChildren(...wanted);
      }
      empty.hidden = wanted.length > 0;
      const unfilled = now.cast.filter(({ who, playedBy }) => !who && !playedBy).map(({ name }) => name);
      gone.hidden = now.gone.length === 0;
      // Only when something is different, or a button could go from under her finger mid-press.
      const goneNow = JSON.stringify([now.gone, unfilled]);
      if (goneNow === goneShown) return;
      goneShown = goneNow;
      goneList.replaceChildren(...now.gone.map((entry) => goneCard(entry, unfilled)));
    },
    /** Puts the cursor in the first box that's still empty. */
    focus() {
      const boxes = [...list.querySelectorAll("textarea")];
      (boxes.find((box) => !box.value) ?? boxes[0])?.focus();
    },
  };
}
