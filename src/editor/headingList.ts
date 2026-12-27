import type { EditorState } from "@codemirror/state";
import { latestFirst, likelyTimes, placesIn, readHeading, writeHeading } from "../fountain/heading";
import { nameKey, placeKey } from "../fountain/names";
import { SCENE } from "../fountain/parse";
import { remember } from "./capitals";
import { enter, isAfterBlank, laidOut } from "./keys";
import { here, reading, visibleSpan, type Target } from "./reading";

/** Something that would finish the heading she's typing. */
export interface HeadingOffer {
  /** What the list shows. */
  label: string;
  detail?: string;
  /** What the whole heading becomes. */
  heading: string;
  /** Nothing more to say, so she goes on to what happens. */
  isDone: boolean;
}

/** `inside the shed`, `EXTERIOR. BEACH`: how somebody writes a heading before they know how. */
const IN_WORDS = /^(int|ext|interior|exterior|inside|indoors|outside|outdoors)\b[\s:;.,–—-]+(\S.*)$/i;

/** Words that mean it's a sentence after all: `Outside it is raining`. */
const SENTENCE = /[.!?…"”]$|\b(?:is|are|was|were|has|have|can|it|he|she|they|we|you|i|there)\b|['’](?:s|re|m) (?:a|the|not|\w+ing)\b/i;

/** Finishes the heading at the cursor: places already in the script, then when it is. */
export function headingOffers(state: EditorState, hasJustSaidWhere = false): HeadingOffer[] {
  const { index, line, at } = here(state);
  const { script, intent } = state.field(reading);
  const [from, to] = visibleSpan(line);
  if (at < to || intent) return [];
  const words = line.text.slice(from, to);
  if (line.kind === "action") return isAfterBlank(state, index) ? offerScene(words) : [];
  if (line.kind !== "scene" || !SCENE.test(words)) return [];

  const [intOrExt] = SCENE.exec(words)!;
  const start = intOrExt.length + /^[\s\-–—]*/.exec(words.slice(intOrExt.length))![0].length;
  const body = words.slice(start);
  const { side, when } = readHeading(words);
  const lead = words.slice(0, start).trimEnd();
  const key = placeKey(body);

  const places = placesIn(script, index);
  const found: HeadingOffer[] = latestFirst(places)
    // Coming back to the same side of a place is likelier.
    .sort((a, b) => Number(b.sides.includes(side)) - Number(a.sides.includes(side)))
    .filter((place) => place.key !== key && (place.key.startsWith(key) || nameKey(place.name).startsWith(nameKey(body))))
    .map(({ name }) => ({ label: name, heading: `${lead} ${name}`, isDone: false }));

  const isWhole = !!key && (hasJustSaidWhere || places.some((place) => place.key === key));
  const dash = /^(.*\S)(?:\s+[-–—]\s*|[-–—]\s+)([^-–—]*)$/.exec(body);
  const last = /^(.*\S)([\s.,]+)(\p{L}{2,})$/u.exec(body);
  const add = (before: string, join: string, typed: string, options: { all: boolean }) => {
    for (const { time, means, common } of likelyTimes(script, index)) {
      if (!time.startsWith(nameKey(typed)) || time === nameKey(typed) || !(common || !options.all)) continue;
      found.push({ label: time, detail: means || undefined, heading: `${words.slice(0, start)}${before}${join}${time}`, isDone: true });
    }
  };
  if (dash) add(dash[1]!, " - ", dash[2]!, { all: !dash[2]!.trim() });
  else if (isWhole && !when) add(body.trimEnd(), " - ", "", { all: true });
  else if (last && !/\b(?:the|a|an|of|my|our)$/i.test(last[1]!)) {
    // Her own full stops stay, as in INT.KITCHEN.DAY. With only a space, the dash goes in.
    add(last[1]!, last[2]!.trim() ? last[2]! : " - ", last[3]!, { all: false });
  }
  return found;
}

/** A line of words that could be a heading. Only ever offered, because it could be a sentence. */
function offerScene(words: string): HeadingOffer[] {
  const [, side, rest] = IN_WORDS.exec(words.trim()) ?? [];
  if (!side || !rest || rest.split(/\s+/).length > 6 || SENTENCE.test(rest)) return [];
  const { place, when } = readHeading(`INT. ${rest}`);
  if (!/\p{L}{2}/u.test(place)) return [];
  const heading = writeHeading({ side: /^[eo]/i.test(side) ? "EXT" : "INT", place, when });
  return [{ label: heading, detail: "new scene", heading, isDone: !!when }];
}

export function takeHeading(target: Target, { heading, isDone }: HeadingOffer) {
  const { line } = here(target.state);
  const [from, to] = visibleSpan(line);
  // So that the Action button can give her own words back.
  if (line.kind === "action") remember(heading, line.text.slice(from, to));
  target.dispatch({
    changes: { from: line.from + from, to: line.from + to, insert: heading },
    selection: { anchor: line.from + from + heading.length },
    ...laidOut,
  });
  if (isDone) enter(target);
}
