import {
  acceptCompletion,
  autocompletion,
  completionKeymap,
  completionStatus,
  currentCompletions,
  startCompletion,
  type Completion,
  type CompletionContext,
  type CompletionResult,
} from "@codemirror/autocomplete";
import { Prec, type EditorState, type Extension } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { nameKey } from "../fountain/names";
import { headingOffers, takeHeading } from "./headingList";
import { isAfterBlank, knownNames, laidOut, toSpeech, writtenName } from "./keys";
import { here, reading, visibleSpan } from "./reading";

/** Names already in the script, with whoever is most likely to speak next first. */
function likelyNames(state: EditorState, index: number) {
  const { lines } = state.field(reading).script;
  const recent: string[] = [];
  for (let i = index - 1; i >= 0; i--) {
    const key = lines[i]!.cue?.key;
    if (key && !recent.includes(key)) recent.push(key);
  }
  // Two people usually take turns, so the last to speak goes after the one before.
  if (recent.length > 1) recent.splice(0, 2, recent[1]!, recent[0]!);
  const own = lines[index]!.cue?.key;
  const elsewhere = new Set(lines.filter((l, i) => l.cue && i !== index).map((l) => l.cue!.key));
  const rank = (key: string) => (recent.includes(key) ? recent.indexOf(key) : recent.length);
  return knownNames(state)
    .filter((name) => name.key !== own || elsewhere.has(name.key))
    .sort((a, b) => rank(a.key) - rank(b.key));
}

function offerNames({ state, pos }: CompletionContext): CompletionResult | null {
  const { index, line } = here(state, pos);
  const [start, end] = visibleSpan(line);
  const typed = line.text.slice(start, end).replace(/\s*\(.*$/, "");
  const key = nameKey(typed);
  const isName = line.kind === "character";
  // On an ordinary line a name is only offered once she has typed enough of one to mean it.
  if (!isName) {
    const intent = state.field(reading).intent;
    if (line.kind !== "action" || intent || !isAfterBlank(state, index) || key.length < 2) return null;
  }
  const options = likelyNames(state, index)
    .filter((name) => name.key.startsWith(key) && !(isName && name.key === key))
    .map((name): Completion => ({ label: name.name, detail: isName ? undefined : "is talking", apply: choose }));
  return options.length ? { from: line.from + start, to: line.from + end, options, filter: false } : null;
}

/** Places she has been to, and what time it is, while she types a heading. */
function offerHeadings({ state, explicit }: CompletionContext): CompletionResult | null {
  const { line } = here(state);
  const [start, end] = visibleSpan(line);
  const options = headingOffers(state, explicit).map(
    (offer): Completion => ({
      label: offer.label,
      detail: offer.detail,
      apply: (view) => {
        takeHeading(view, offer);
        // After where comes when.
        if (!offer.isDone) startCompletion(view);
      },
    }),
  );
  return options.length ? { from: line.from + start, to: line.from + end, options, filter: false } : null;
}

/** Choosing a name finishes the line, so she goes straight on to what they say. */
function choose(view: EditorView, { label }: Completion) {
  const { index } = here(view.state);
  view.dispatch(...toSpeech(view.state, index, writtenName(label)), laidOut);
}

/** Tab takes the first thing offered. Enter only takes one she has picked, or a name typed in full. */
function takeFirst(view: EditorView): boolean {
  if (completionStatus(view.state) !== "active") return false;
  if (acceptCompletion(view)) return true;
  const [first] = currentCompletions(view.state);
  if (typeof first?.apply === "function") first.apply(view, first, 0, 0);
  return !!first;
}

/** Starting an empty name shows everyone who has spoken, before she types anything. */
const offerOnNewName = EditorView.updateListener.of(({ view, state, startState }) => {
  const { intent } = state.field(reading);
  if (intent?.kind !== "character" || startState.field(reading).intent?.kind === "character") return;
  const { line } = here(state);
  if (line.text.slice(...visibleSpan(line)).trim() === "") queueMicrotask(() => startCompletion(view));
});

export const nameList: Extension = [
  offerOnNewName,
  autocompletion({
    override: [offerNames, offerHeadings],
    selectOnOpen: false,
    defaultKeymap: false,
    icons: false,
    interactionDelay: 0,
    tooltipClass: () => "name-list",
  }),
  Prec.highest(keymap.of([{ key: "Tab", run: takeFirst }, ...completionKeymap])),
];
