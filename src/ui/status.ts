import type { SaveState } from "../store/keeper";
import { h, icon, ICONS } from "./dom";

interface Look {
  words: string;
  detail?: string;
  /** What the one button that puts it right says. */
  button?: string;
}

const LOOKS: Record<SaveState, Look> = {
  saving: { words: "Saving…" },
  computer: { words: "Saved on this computer" },
  file: { words: "Saved to your file" },
  "file-only": { words: "Saved to your file", detail: "We can’t keep a copy on this computer." },
  "file-slow": { words: "Saved on this computer", detail: "Your file is taking a while." },
  "file-asks": {
    words: "Not saved to your file yet",
    detail: "Your words are safe on this computer.",
    button: "Save to it again",
  },
  "file-missing": {
    words: "We can’t find your file",
    detail: "Your words are safe on this computer.",
    button: "Save it somewhere",
  },
  "file-failed": {
    words: "Not saved to your file",
    detail: "Your words are safe on this computer.",
    button: "Try again",
  },
  "file-changed": {
    words: "Your file was changed somewhere else",
    detail: "Nothing has been replaced.",
    button: "Choose which to keep",
  },
  failed: {
    words: "Not saved on this computer",
    detail: "Save it as a file to keep it safe.",
    button: "Save as a file",
  },
};

export const isProblem = (state: SaveState) => !!LOOKS[state].button;

/** Says where her words are. Quiet when all is well, and one plain sentence and button when not. */
export function createStatus(onFix: (state: SaveState) => void) {
  const quiet = h("p", { class: "status" });
  // Only problems are read out: hearing "Saved" after every pause would be maddening.
  const loud = h("div", { class: "problem", role: "alert" });
  const update = (state: SaveState) => {
    const { words, detail, button } = LOOKS[state];
    quiet.hidden = !!button;
    if (loud.dataset.state === state || (!button && !loud.dataset.state)) {
      if (!button) quiet.replaceChildren(...calm(state, words, detail));
      return;
    }
    if (!button) {
      delete loud.dataset.state;
      loud.replaceChildren();
      quiet.replaceChildren(...calm(state, words, detail));
      return;
    }
    loud.dataset.state = state;
    loud.replaceChildren(
      icon(ICONS.problem),
      h("p", {}, h("strong", {}, `${words}.`), " ", detail),
      h("button", { type: "button", class: "press small", on: { click: () => onFix(state) } }, button),
    );
  };
  return { quiet, loud, update };
}

const calm = (state: SaveState, words: string, detail?: string) => [
  ...(state === "saving" ? [] : [icon(ICONS.safe)]),
  h("span", {}, detail ? `${words}. ${detail}` : words),
];
