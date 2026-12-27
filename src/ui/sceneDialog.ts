import { capitals } from "../fountain/names";
import { latestFirst, likelySide, writeHeading, type Heading, type Place, type Side } from "../fountain/heading";
import { openDialog } from "./dialog";
import { h } from "./dom";

const SIDES: Record<Side, string> = { INT: "Inside", EXT: "Outside", "INT/EXT": "Both" };

const inSentence = (time: string) =>
  time === "CONTINUOUS" ? "Straight after" : time.charAt(0).toUpperCase() + time.slice(1).toLowerCase();

/** Enough places to be useful without filling the window. */
const PLACES = 6;

/** Asks inside or outside, where, and when, and gives back the heading to write. */
export function askForScene(options: {
  start: Heading;
  isChange: boolean;
  /** Places already in the script, to go back to. */
  places: Place[];
  /** When it could be, the likeliest first. */
  times: { time: string }[];
}): Promise<string | undefined> {
  const { start, isChange, places } = options;
  // Until she says, inside or outside follows the place: the garden is outside, and so is
  // anywhere that was outside before.
  let followsPlace = !isChange;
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
      on: { input: () => setPlace(where.value) },
    });
    const update = (change: Partial<Heading>) => {
      Object.assign(heading, change);
      preview.textContent = writeHeading({ ...heading, place: heading.place.trim() || "…" });
    };
    const setPlace = (place: string) => {
      update({ place, ...(followsPlace && { side: likelySide(place, places) ?? "INT" }) });
      for (const input of form.querySelectorAll<HTMLInputElement>("[name=side]")) input.checked = input.value === heading.side;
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
    // "Both" is only there once she has used it.
    const usesBoth = start.side === "INT/EXT" || places.some(({ sides }) => sides.at(-1) === "INT/EXT");
    const sides = (Object.entries(SIDES) as [Side, string][]).filter(([side]) => side !== "INT/EXT" || usesBoth);
    const times = new Set(options.times.map(({ time }) => time));
    if (start.when) times.add(capitals(start.when));

    const form: HTMLFormElement = h(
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
      h("fieldset", {}, h("legend", {}, "Inside or outside?"), pick("side", sides, start.side, (side) => {
        followsPlace = false;
        update({ side });
      })),
      h(
        "div",
        { class: "field" },
        h("label", {}, h("span", {}, "Where?"), where),
        places.length > 0 &&
          h(
            "div",
            { class: "places", role: "group", "aria-label": "Places in this script" },
            ...latestFirst(places).slice(0, PLACES).map(({ name: place }) =>
              h(
                "button",
                {
                  type: "button",
                  class: "chip",
                  on: {
                    click: () => {
                      where.value = place;
                      setPlace(place);
                      where.focus();
                    },
                  },
                },
                place,
              ),
            ),
          ),
      ),
      h("fieldset", {}, h("legend", {}, "When?"), pick("when", [...times].map((time) => [time, inSentence(time)]), capitals(start.when), (when) => update({ when }))),
      preview,
      h(
        "div",
        { class: "choices" },
        h("button", { type: "submit", class: "press main" }, isChange ? "Change it" : "Add the scene"),
        h("button", { type: "button", class: "press", on: { click: () => close() } }, "Never mind"),
      ),
    );
    setPlace(heading.place);
    return [form];
  });
}
