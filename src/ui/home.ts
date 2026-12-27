import app from "../../app.json" with { type: "json" };
import { charactersIn, parse, scenesIn } from "../fountain/parse";
import { readTitlePage } from "../fountain/front";
import { encodeFile } from "../lib/textFile";
import { download } from "../store/files";
import type { SavedScript } from "../store/library";
import { h } from "./dom";

export interface HomeActions {
  write(): void;
  open(): void;
  resume(script: SavedScript): void;
  remove(script: SavedScript): void;
}

export const nameOf = (script: SavedScript, parsed = parse(script.text)) =>
  readTitlePage(parsed).title.trim() || script.file?.name.replace(/\.(fountain|txt)$/i, "") || "No title yet";

export function createHome(scripts: SavedScript[], actions: HomeActions, message?: string): HTMLElement {
  return h(
    "main",
    { class: scripts.length ? "home" : "home is-empty" },
    h(
      "header",
      { class: "marquee" },
      h("h1", {}, app.name, h("span", { class: "stop" }, ".")),
      h("img", { src: `${import.meta.env.BASE_URL}sunburst.svg`, alt: "", class: "sunburst", width: 96, height: 96 }),
    ),
    h(
      "div",
      { class: "home-buttons" },
      h("button", { type: "button", class: "press main big", on: { click: actions.write } }, "New script"),
      h("button", { type: "button", class: "press big", on: { click: actions.open } }, "Open a script"),
    ),
    message && h("p", { class: "home-message", role: "alert" }, message),
    scripts.length > 0 &&
      h(
        "section",
        { "aria-labelledby": "your-scripts" },
        h("h2", { id: "your-scripts", class: "home-title" }, "Your scripts"),
        h("ul", { class: "shelf" }, ...scripts.map((script) => card(script, actions))),
      ),
  );
}

function card(script: SavedScript, actions: HomeActions) {
  try {
    return scriptCard(script, actions, parse(script.text));
  } catch {
    // A script we cannot lay out must never block access to the rest of the library.
    const name = script.file?.name ?? "My script.fountain";
    const save = () => download(encodeFile(script.text, script.style), "text/plain", name);
    return h("li", { class: "take" },
      h("p", {}, `We couldn’t read “${name}”. You can still save the text.`),
      h("button", { type: "button", class: "press", on: { click: save } }, "Download a copy"),
    );
  }
}

function scriptCard(script: SavedScript, actions: HomeActions, parsed: ReturnType<typeof parse>) {
  const name = nameOf(script, parsed);
  const count = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : `${n} ${many}`);
  const facts = [
    count(scenesIn(parsed).length, "scene", "scenes"),
    count(charactersIn(parsed).length, "character", "characters"),
  ].join(", ");
  return h(
    "li",
    { class: "take" },
    h(
      "button",
      { type: "button", class: "take-open", on: { click: () => actions.resume(script) } },
      h("span", { class: "stick", "aria-hidden": "true" }),
      h(
        "span",
        { class: "take-body" },
        h("span", { class: "take-name" }, name),
        h("span", { class: "take-facts" }, facts),
        h("span", { class: "take-facts" }, script.label ?? `Changed ${whenWas(script.changedAt)}`),
      ),
    ),
    h(
      "button",
      { type: "button", class: "take-remove", "aria-label": `Remove ${name}`, on: { click: () => actions.remove(script) } },
      "Remove",
    ),
  );
}

export function whenWas(time: number, now = new Date()): string {
  const then = new Date(time);
  const dayStart = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  const days = Math.round((dayStart(now) - dayStart(then)) / 86_400_000);
  const clock = then.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (days <= 0) return `today at ${clock}`;
  if (days === 1) return `yesterday at ${clock}`;
  const year = then.getFullYear() === now.getFullYear() ? undefined : "numeric";
  return `on ${then.toLocaleDateString("en-GB", { day: "numeric", month: "long", year })}`;
}
