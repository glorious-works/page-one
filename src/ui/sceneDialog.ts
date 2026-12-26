import { capitals } from "../fountain/names";
import { TIMES, writeHeading, type Heading, type Side } from "../fountain/heading";
import { openDialog } from "./dialog";
import { h } from "./dom";

const SIDES: Record<Side, string> = { INT: "Inside", EXT: "Outside", "INT/EXT": "Both" };

const inSentence = (time: string) => time.charAt(0) + time.slice(1).toLowerCase();

/** Asks inside or outside, where, and when, and gives back the heading to write. */
export function askForScene(options: {
  start: Heading;
  isChange: boolean;
  /** Places already in the script, to go back to. */
  places: string[];
}): Promise<string | undefined> {
  const { start, isChange, places } = options;
  return openDialog<string>(isChange ? "Change the scene" : "New scene", (close) => {
    const heading = { ...start };
    const preview = h("p", { class: "heading-preview", "aria-live": "polite" });
    const where = h("input", {
      type: "text",
      name: "where",
      class: "box",
      value: start.place,
      placeholder: "the kitchen",
      autocomplete: "off",
      spellcheck: "true",
      autofocus: true,
      on: { input: () => update({ place: where.value }) },
    });
    const update = (change: Partial<Heading>) => {
      Object.assign(heading, change);
      preview.textContent = writeHeading({ ...heading, place: heading.place.trim() || "…" });
    };
    const pick = <T extends string>(name: string, options: [T, string][], chosen: string, set: (value: T) => void) =>
      h(
        "div",
        { class: "picks" },
        ...options.map(([value, label]) =>
          h(
            "label",
            { class: "pick" },
            h("input", { type: "radio", name, value, checked: value === chosen, on: { change: () => set(value) } }),
            h("span", {}, label),
          ),
        ),
      );
    const sides = (["INT", "EXT", ...(start.side === "INT/EXT" ? ["INT/EXT"] : [])] as Side[]).map(
      (side): [Side, string] => [side, SIDES[side]],
    );
    const isOwnTime = start.when && !TIMES.some((time) => time === capitals(start.when));
    const times = [...TIMES, ...(isOwnTime ? [start.when] : [])].map((time): [string, string] => [time, inSentence(time)]);
    update({});

    const form = h(
      "form",
      {
        method: "dialog",
        on: {
          submit: (event) => {
            event.preventDefault();
            if (heading.place.trim()) close(writeHeading(heading));
            else where.focus();
          },
        },
      },
      h("fieldset", {}, h("legend", {}, "Inside or outside?"), pick("side", sides, start.side, (side) => update({ side }))),
      h(
        "div",
        { class: "field" },
        h("label", {}, h("span", {}, "Where?"), where),
        places.length > 0 &&
          h(
            "div",
            { class: "places", role: "group", "aria-label": "Places in this script" },
            ...places.map((place) =>
              h(
                "button",
                {
                  type: "button",
                  class: "chip",
                  on: {
                    click: () => {
                      where.value = place;
                      update({ place });
                      where.focus();
                    },
                  },
                },
                place,
              ),
            ),
          ),
      ),
      h("fieldset", {}, h("legend", {}, "When?"), pick("when", times, capitals(start.when), (when) => update({ when }))),
      preview,
      h(
        "div",
        { class: "choices" },
        h("button", { type: "submit", class: "press main" }, isChange ? "Change it" : "Add the scene"),
        h("button", { type: "button", class: "press", on: { click: () => close() } }, "Never mind"),
      ),
    );
    return [form];
  });
}
