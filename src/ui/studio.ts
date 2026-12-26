import { redo, redoDepth, undo, undoDepth } from "@codemirror/commands";
import { EditorView, type ViewUpdate } from "@codemirror/view";
import {
  EXTENSIONS,
  headingToChange,
  pressAction,
  pressCharacter,
  pressCutTo,
  pressDirection,
  pressTogether,
  speechAt,
  toggleExtension,
  writeScene,
  type Extension,
} from "../editor/buttons";
import { createEditor, editFront, startUndoStep } from "../editor/editor";
import { bodyStart, here, reading } from "../editor/reading";
import { dropFromCast, editCast, moveCast, type CastEntry } from "../fountain/cast";
import { readCastList, readTitlePage, setCastList, setTitlePage } from "../fountain/front";
import { readHeading } from "../fountain/heading";
import { scenesIn, type Kind } from "../fountain/parse";
import { createCastPage } from "./castPage";
import { h, icon, ICONS } from "./dom";
import { askForScene } from "./sceneDialog";
import { createSlip } from "./slip";
import { createStrip } from "./strip";

type ButtonName = "scene" | "action" | "character" | "direction" | "together" | "cutTo";

/** Which button matches each kind of line. An empty line is action until it's something else. */
const BUTTON_FOR: Partial<Record<Kind, ButtonName>> = {
  scene: "scene",
  action: "action",
  blank: "action",
  centred: "action",
  character: "character",
  dialogue: "character",
  direction: "direction",
  transition: "cutTo",
};

const EXTRAS: Record<Extension, [label: string, hint: string]> = {
  "V.O.": ["Voice-over", "heard over the scene"],
  "O.S.": ["Off screen", "nearby, but we can’t see them"],
};

export interface Studio {
  element: HTMLElement;
  view: EditorView;
  /** Shows a short message until she does something else. */
  say(message: string, stamped?: boolean): void;
  destroy(): void;
}

/** The writing screen: the scenes on one side, the page in the middle, the buttons on the other. */
export function createStudio(options: {
  text: string;
  cursor?: number;
  bar: HTMLElement[];
  onChange: (text: string, cursor: number) => void;
}): Studio {
  const editor = createEditor({ text: options.text, cursor: options.cursor, onUpdate });
  const { view } = editor;

  // Title page

  const titleBox = frontBox("title", "What’s it called?", "Title");
  const authorBox = frontBox("author", "your name", "Who wrote it");
  const otherDetails = h("p", { class: "front-other" });
  const front = h(
    "header",
    { class: "front" },
    titleBox,
    h("label", { class: "by" }, h("span", {}, "by"), authorBox),
    otherDetails,
  );

  function frontBox(key: "title" | "author", placeholder: string, label: string) {
    const box: HTMLInputElement = h("input", {
      type: "text",
      class: `front-${key}`,
      placeholder,
      "aria-label": label,
      autocomplete: "off",
      spellcheck: key === "title" ? "true" : "false",
      on: {
        focus: () => startUndoStep(view),
        input: () => editFront(view, setTitlePage(view.state.doc.toString(), key, box.value)),
        keydown: (event) => {
          if (event.isComposing || !["Enter", "ArrowDown", "ArrowUp"].includes(event.key)) return;
          event.preventDefault();
          if (event.key === "ArrowUp") titleBox.focus();
          else if (key === "title") authorBox.focus();
          else view.focus();
        },
      },
    });
    return box;
  }

  function updateFront() {
    const { title, author, other } = readTitlePage(view.state.field(reading).script);
    // Left alone when only the spaces at the end differ, or she couldn't type one.
    if (titleBox.value.trim() !== title.trim()) titleBox.value = title;
    if (authorBox.value.trim() !== author.trim()) authorBox.value = author;
    otherDetails.textContent = other.join("\n");
    otherDetails.hidden = other.length === 0;
  }

  // Buttons

  const slip = createSlip();
  const press = (name: ButtonName, label: string, hint: string, run: () => string | undefined | void) => {
    const button = h(
      "button",
      {
        type: "button",
        class: "press tool",
        on: {
          click: () => {
            const message = run();
            if (name !== "scene") view.focus();
            if (message) slip.say(message);
          },
        },
      },
      h("span", { class: "tool-name" }, label),
      h("span", { class: "tool-hint" }, hint),
    );
    return [name, button] as const;
  };
  const buttons = new Map([
    press("scene", "Scene", "Where are we?", () => void newScene()),
    press("action", "Action", "What happens?", () => pressAction(view)),
    press("character", "Character", "Who’s talking?", () => pressCharacter(view)),
    press("direction", "Direction", "How do they say it?", () => pressDirection(view)),
    press("together", "Together", "Both at once", () => pressTogether(view)),
    press("cutTo", "Cut to", "Jump to a new scene", () => pressCutTo(view)),
  ]);

  const extrasTitle = h("p", { class: "extras-title", id: "extras-title" });
  const extraButtons = (Object.keys(EXTRAS) as Extension[]).map((extension) => {
    const [label, hint] = EXTRAS[extension];
    const button = h(
      "button",
      {
        type: "button",
        class: "press extra",
        on: {
          click: () => {
            toggleExtension(view, extension);
            view.focus();
          },
        },
      },
      h("span", { class: "tool-name" }, label),
      h("span", { class: "tool-hint" }, hint),
    );
    return [extension, button] as const;
  });
  const extras = h(
    "div",
    { class: "extras", role: "group", "aria-labelledby": "extras-title" },
    extrasTitle,
    ...extraButtons.map(([, button]) => button),
  );

  async function newScene() {
    const { heading, words } = headingToChange(view.state);
    const scenes = scenesIn(view.state.field(reading).script).map((scene) => readHeading(scene.heading));
    const places = [...new Set(scenes.map((scene) => scene.place).filter(Boolean))].reverse().slice(0, 6);
    const answer = await askForScene({
      start: heading ? readHeading(words) : { side: "INT", place: words, when: "DAY" },
      isChange: !!heading,
      places,
    });
    if (answer) writeScene(view, answer);
    view.focus();
  }

  function updateButtons() {
    const { state } = view;
    const { line } = here(state);
    const now = BUTTON_FOR[line.kind];
    for (const [name, button] of buttons) {
      if (name === now) button.setAttribute("aria-current", "true");
      else button.removeAttribute("aria-current");
      if (name === "together") button.setAttribute("aria-pressed", String(!!line.side));
    }
    const cue = line.kind === "character" ? line.cue : line.kind === "blank" ? undefined : speechAt(state)?.cue.cue;
    extras.hidden = !cue;
    if (!cue) return;
    extrasTitle.textContent = `${cue.name || "This character"} is…`;
    for (const [extension, button] of extraButtons) {
      const isOn = cue.extensions.some((e) => EXTENSIONS[extension].test(e));
      button.setAttribute("aria-pressed", String(isOn));
    }
  }

  // The cast page

  const text = () => view.state.doc.toString();
  const cast = createCastPage({
    edit: (name, details) => changeCast((entries) => editCast(entries, name, details)),
    move: (from, to) => {
      changeCast((entries) => moveCast(entries, from, to));
      cast.focus();
    },
    drop: (name) => {
      changeCast((entries) => dropFromCast(entries, name));
      cast.focus();
    },
  });
  cast.element.addEventListener("focusin", () => startUndoStep(view));
  function changeCast(change: (entries: CastEntry[]) => CastEntry[]) {
    editFront(view, setCastList(text(), change(readCastList(text()))));
  }

  const switches = (["Script", "Cast"] as const).map((label) =>
    h("button", { type: "button", class: "switch", on: { click: () => show(label, true) } }, label),
  );
  let showing: "Script" | "Cast" = "Script";
  function show(wanted: "Script" | "Cast", focus = false) {
    showing = wanted;
    element.classList.toggle("shows-cast", showing === "Cast");
    for (const button of switches) button.setAttribute("aria-pressed", String(button.textContent === showing));
    if (showing === "Cast") updateCast();
    if (focus) (showing === "Cast" ? cast : view).focus();
  }
  const updateCast = () => cast.update(view.state.field(reading).script, readCastList(text()));

  // Undo and redo

  /** Undoes or redoes, and shows the page it happened on, so that nothing changes out of sight. */
  const step = (run: typeof undo) => {
    const before = JSON.stringify(readCastList(text()));
    if (!run(view)) return;
    const page = JSON.stringify(readCastList(text())) === before ? "Script" : "Cast";
    if (page !== showing) show(page, true);
  };
  const historyButton = (label: string, path: string, run: typeof undo) =>
    h(
      "button",
      {
        type: "button",
        class: "press small",
        "aria-label": label,
        title: label,
        on: { click: () => step(run) },
      },
      icon(path),
    );
  const undoButton = historyButton("Undo", ICONS.undo, undo);
  const redoButton = historyButton("Redo", ICONS.redo, redo);
  const updateHistory = () => {
    // Greyed out but still in the tab order, so the focus isn't lost when there's no more to undo.
    undoButton.setAttribute("aria-disabled", String(undoDepth(view.state) === 0));
    redoButton.setAttribute("aria-disabled", String(redoDepth(view.state) === 0));
  };
  // The boxes for the title and the cast are part of the same history as the script.
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey) return;
    if (document.querySelector("dialog[open]")) return;
    const key = event.key.toLowerCase();
    if (key !== "z" && key !== "y") return;
    event.preventDefault();
    step(key === "y" || event.shiftKey ? redo : undo);
  };
  document.addEventListener("keydown", onKeyDown);

  const strip = createStrip((pos) => {
    view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: "start", yMargin: 24 }) });
    view.focus();
  });

  function onUpdate(update: ViewUpdate) {
    if (!update.docChanged && !update.selectionSet && !update.transactions.length) return;
    refresh();
    if (update.docChanged || update.selectionSet) {
      options.onChange(editor.text(), view.state.selection.main.head);
    }
  }

  function refresh() {
    const { script } = view.state.field(reading);
    updateFront();
    updateButtons();
    updateHistory();
    strip.update(script, here(view.state).index);
    if (showing === "Cast") updateCast();
  }

  const sheet = h("div", { class: "sheet" }, front, view.dom);
  const desk = h("main", { class: "desk" }, sheet);
  // The empty part of the page below the script belongs to the last line.
  sheet.addEventListener("mousedown", (event) => {
    if (event.target !== sheet) return;
    event.preventDefault();
    view.dispatch({ selection: { anchor: view.state.doc.length } });
    view.focus();
  });
  const element = h(
    "div",
    { class: "studio" },
    h(
      "header",
      { class: "bar" },
      ...options.bar.slice(0, 1),
      h("div", { class: "switches", role: "group", "aria-label": "Show" }, ...switches),
      undoButton,
      redoButton,
      h("div", { class: "bar-end" }, ...options.bar.slice(1)),
    ),
    strip.element,
    desk,
    h("aside", { class: "bench", "aria-label": "Script buttons" }, ...buttons.values(), extras),
    cast.element,
    slip.element,
  );
  // Pressing Save, or missing a button and hitting the bench, mustn't take the cursor away: she
  // would go on typing and nothing would appear. Boxes and the page itself still take it.
  element.addEventListener("mousedown", (event) => {
    const { target } = event;
    if (target instanceof Element && !target.closest("input, textarea, label, .cm-editor")) event.preventDefault();
  });
  show("Script");
  refresh();
  queueMicrotask(() => {
    if (view.state.doc.length === bodyStart(view.state) && !titleBox.value) titleBox.focus();
    else {
      view.dispatch({ effects: EditorView.scrollIntoView(view.state.selection.main.head, { y: "center" }) });
      view.focus();
    }
  });

  return {
    element,
    view,
    say: slip.say,
    destroy() {
      slip.clear();
      document.removeEventListener("keydown", onKeyDown);
      view.destroy();
    },
  };
}
