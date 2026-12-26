import { h } from "./dom";

/**
 * A slip of paper stamped THE END, saying where the PDF went. It stays until she does something
 * else, and never gets in the way of what she does.
 */
export function theEnd(message: string): HTMLElement {
  const slip = h(
    "div",
    { class: "slip" },
    h("p", { class: "stamp", "aria-hidden": "true" }, "The end"),
    h("p", {}, message),
  );
  const gone = new AbortController();
  const clear = () => {
    gone.abort();
    slip.remove();
  };
  for (const event of ["keydown", "pointerdown", "hashchange"] as const) {
    addEventListener(event, clear, { signal: gone.signal, capture: true });
  }
  return slip;
}
