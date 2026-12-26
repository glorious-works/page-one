import { h } from "./dom";

/**
 * Short messages, on a slip of paper in the corner. Each stays until she does something else,
 * and never gets in the way of what she does: clicks go straight through it.
 */
export function createSlip() {
  const element = h("div", { role: "status" });
  let gone: AbortController | undefined;
  const clear = () => {
    gone?.abort();
    element.replaceChildren();
  };
  return {
    element,
    clear,
    /** `stamped` is for the end of a script: THE END lands on the slip like a rubber stamp. */
    say(message: string, stamped = false) {
      clear();
      gone = new AbortController();
      for (const event of ["keydown", "pointerdown"] as const) {
        addEventListener(event, clear, { signal: gone.signal, capture: true });
      }
      element.append(
        h(
          "div",
          { class: "slip" },
          stamped && h("p", { class: "stamp", "aria-hidden": "true" }, "The end"),
          h("p", {}, message),
        ),
      );
    },
  };
}
