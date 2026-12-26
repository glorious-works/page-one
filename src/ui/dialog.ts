import { h } from "./dom";

export interface Choice<T> {
  label: string;
  value: T;
  /** The one to draw the eye to. */
  main?: boolean;
}

/** Shows a dialog and gives back whatever `close` was called with, or nothing if it was dismissed. */
export function openDialog<T>(
  title: string,
  build: (close: (value?: T) => void) => HTMLElement[],
): Promise<T | undefined> {
  return new Promise((resolve) => {
    const heading = h("h2", { id: "dialog-title" }, title);
    const dialog = h("dialog", { class: "card", "aria-labelledby": "dialog-title" }, heading);
    // Answers straight away rather than when the browser gets round to its close event, so that
    // whatever she types next already has somewhere to go.
    const close = (value?: T) => {
      dialog.close();
      dialog.remove();
      resolve(value);
    };
    dialog.append(...build(close));
    dialog.addEventListener("close", () => close());
    document.body.append(dialog);
    dialog.showModal();
  });
}

/** Asks one question. The first choice has the focus, so make it the one that loses nothing. */
export function ask<T>(title: string, words: string[], choices: Choice<T>[]): Promise<T | undefined> {
  return openDialog<T>(title, (close) => [
    ...words.map((text) => h("p", {}, text)),
    h(
      "div",
      { class: "choices" },
      ...choices.map(({ label, value, main }, i) =>
        h(
          "button",
          {
            type: "button",
            class: main ? "press main" : "press",
            autofocus: i === 0,
            on: { click: () => close(value) },
          },
          label,
        ),
      ),
    ),
  ]);
}
