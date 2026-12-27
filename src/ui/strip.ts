import { readHeading } from "../fountain/heading";
import { scenesIn, type Script } from "../fountain/parse";
import { openDialog } from "./dialog";
import { h, play } from "./dom";

/** The scenes down the side, as frames of film under a clapperboard. */
export function createStrip(goTo: (pos: number) => void) {
  const slateNumber = h("span", { class: "slate-number" });
  const slateLabel = h("span", { class: "slate-label" });
  const clapper = h(
    "div",
    { class: "clapper", "aria-hidden": "true" },
    h("div", { class: "stick" }),
    h("div", { class: "slate" }, slateLabel, slateNumber),
  );
  const frames = h("ol", { class: "frames" });
  const element = h("nav", { class: "strip", "aria-label": "Scenes" }, clapper, h("div", { class: "film" }, frames));

  // A narrow window has no room for the film strip. Reuse its labels and destinations.
  const jump = h("button", {
    type: "button",
    class: "press jump",
    "aria-haspopup": "dialog",
    on: { click: async () => {
      const index = await openDialog<number>("Go to a scene", (close) => [
        h("div", { class: "scene-choices" }, ...labels.map((label, i) =>
          h("button", {
            type: "button",
            class: "press",
            "aria-current": i === current ? "true" : undefined,
            on: { click: () => close(i) },
          }, label),
        )),
        h("button", { type: "button", class: "press", on: { click: () => close() } }, "Go back"),
      ]);
      if (index !== undefined) goTo(positions[index]!);
    } },
  }, "Scenes");
  let labels: string[] = [];
  let shown = "";
  let count: number | undefined;
  let current = -1;

  const update = (script: Script, cursorLine: number) => {
    const scenes = scenesIn(script);
    const key = scenes.map((scene) => `${scene.number} ${scene.heading}`).join("\n");
    if (key !== shown || count === undefined) {
      labels = scenes.map(({ number, heading }) => `${number}. ${heading}`);
      jump.hidden = scenes.length === 0;
      shown = key;
      current = -1;
      frames.replaceChildren(
        ...scenes.map(({ number, heading }, i) => {
          const { side, place, when } = readHeading(heading);
          const details = [side === "INT" ? "Inside" : side === "EXT" ? "Outside" : "In and out", when.toLowerCase()];
          return h(
            "li",
            {},
            h(
              "button",
              { type: "button", class: "frame", on: { click: () => goTo(positions[i]!) } },
              h("span", { class: "frame-number" }, number),
              h("span", { class: "frame-place" }, place || heading),
              h("span", { class: "frame-when" }, details.filter(Boolean).join(", ")),
            ),
          );
        }),
      );
      frames.parentElement!.hidden = scenes.length === 0;
      if (count !== undefined && scenes.length > count) play(clapper, "snap");
      count = scenes.length;
    }
    positions = scenes.map((scene) => scene.line.from + scene.line.text.length);

    const cursor = script.lines[cursorLine]!.from;
    const now = scenes.findLastIndex((scene) => scene.line.from <= cursor);
    slateLabel.textContent = scenes.length ? "Scene" : "Scenes";
    slateNumber.textContent = scenes[Math.max(now, 0)]?.number ?? "0";
    if (now === current) return;
    current = now;
    for (const [i, item] of [...frames.children].entries()) {
      const button = item.firstElementChild!;
      if (i === now) {
        button.setAttribute("aria-current", "true");
        button.scrollIntoView({ block: "nearest" });
      } else button.removeAttribute("aria-current");
    }
  };
  let positions: number[] = [];
  return { element, jump, update };
}
