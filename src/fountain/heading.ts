import { capitals, placeKey } from "./names";
import { SCENE, scenesIn, type Script } from "./parse";

export type Side = "INT" | "EXT" | "INT/EXT";

export interface Heading {
  side: Side;
  place: string;
  when: string;
}

/** The times on the buttons. A heading can still say anything. */
export const TIMES = ["DAY", "NIGHT", "MORNING", "AFTERNOON", "EVENING"] as const;

/** Times that only mean something after another scene, with what they mean. */
export const CARRYING_ON = { LATER: "some time has passed", CONTINUOUS: "straight after, no gap" } as const;

/** Offered once she starts typing one, so that the list of times stays short. */
export const OTHER_TIMES = { DAWN: "the sun is coming up", DUSK: "the sun is going down", MIDNIGHT: "", MIDDAY: "" } as const;

const TIME =
  "(?:(?:early|late|later that|the next|the same|next|that|same)\\s+)?(?:day|night|morning|afternoon|evening|dawn|dusk|sunrise|sunset|midnight|noon|midday|lunchtime|teatime|bedtime)|(?:moments |much )?later|continuous|same time|same";
const ENDS_IN_TIME = new RegExp(`^(.*?)(\\s*[-–—.,(]+\\s*|\\s+(?:at\\s+)?)((?:${TIME})(?:\\s*[-–—.,]\\s*(?:${TIME}))*)\\)?\\s*\\.?$`, "i");

/** `THE LONG NIGHT` is a place, so a time with only a space before it can't follow these. */
const NEEDS_MORE = /(?:^|\s)(?:the|a|an|one|this|every|last|first|long|dark|good|of|and)$/i;

/** Takes a heading apart, whether it's `INT. KITCHEN - DAY`, `INT.KITCHEN.DAY` or `INT KITCHEN DAY`. */
export function readHeading(text: string): Heading {
  const words = text.trim().replace(/^\.(?=\S)/, "");
  const start = SCENE.exec(words)?.[0] ?? "";
  // An establishing shot (EST.) shows a place from outside.
  const side = /\/|^i.*e/i.test(start) ? "INT/EXT" : /^e/i.test(start) ? "EXT" : "INT";
  const rest = words
    .slice(start.length)
    .replace(/^[\s\-–—.,:]+/, "")
    .replace(/\s*[-–—]+\s*$/, "")
    .trim();
  const [, place, gap, when] = ENDS_IN_TIME.exec(rest) ?? [];
  const dashed = /^(.*\S)\s+[-–—]\s+(.+)$/.exec(rest);
  const isMarked = /[-–—.,(]/.test(gap ?? "");
  if (place && when && (isMarked || (!dashed && !NEEDS_MORE.test(place)))) return { side, place, when };
  if (dashed) return { side, place: dashed[1]!, when: dashed[2]! };
  return { side, place: rest, when: "" };
}

export function writeHeading({ side, place, when }: Heading): string {
  const start = side === "INT/EXT" ? "INT./EXT." : `${side}.`;
  const tidy = (text: string) => capitals(text.replace(/\s+/g, " ").trim());
  return `${start} ${tidy(place)}${when.trim() ? ` - ${tidy(when)}` : ""}`;
}

export interface Place {
  key: string;
  /** As it is first written. */
  name: string;
  /** Whether each of its scenes is inside or outside, in order. */
  sides: Side[];
  /** The numbers of its scenes. */
  scenes: string[];
  /** Where its last scene comes among them all. */
  last: number;
}

/** The places she's most likely to go back to: the one she used last comes first. */
export const latestFirst = (places: readonly Place[]) => [...places].sort((a, b) => b.last - a.last);

/** Every place in the script, in order of appearance. Leaves out one line, if she's writing it. */
export function placesIn(script: Script, except?: number): Place[] {
  const found = new Map<string, Place>();
  for (const [i, { line, number, heading }] of scenesIn(script).entries()) {
    if (except !== undefined && script.lines[except] === line) continue;
    const { side, place } = readHeading(heading);
    const key = placeKey(place);
    if (!key) continue;
    if (!found.has(key)) found.set(key, { key, name: place, sides: [], scenes: [], last: i });
    const known = found.get(key)!;
    known.sides.push(side);
    known.scenes.push(number);
    known.last = i;
  }
  return [...found.values()];
}

/** Places that are nearly always outdoors, going by the last word: a garden, but not a garden shed. */
const OUTDOORS =
  /(?:^|[\s-])(?:garden|yard|backyard|courtyard|graveyard|churchyard|cemetery|park|playground|beach|seaside|shore|coast|sea|ocean|island|cliff|clifftop|harbour|pier|dock|river|riverbank|lake|pond|stream|canal|waterfall|bridge|forest|wood|woodland|jungle|swamp|field|meadow|farm|hill|hilltop|hillside|mountain|mountaintop|volcano|valley|desert|street|road|lane|path|alley|pavement|motorway|driveway|roof|rooftop|sky|moon|planet|space|town|village|city|zoo|campsite|battlefield|treetop|bush|outside)s?$/i;

/** Whether a place is likely to be inside or outside: how it was last time, or what kind it is. */
export function likelySide(place: string, known: readonly Place[]): Side | undefined {
  const before = known.find(({ key }) => key === placeKey(place));
  if (before) return before.sides.at(-1);
  return OUTDOORS.test(place.trim()) ? "EXT" : undefined;
}

/** The time of day it was in the last scene before a line that says, since the next is often the same. */
export function timeBefore(script: Script, line = Infinity): string | undefined {
  return scenesIn(script)
    .filter((scene) => script.lines.indexOf(scene.line) < line)
    .map((scene) => readHeading(scene.heading).when)
    .findLast((when) => when && !/later|continuous|same/i.test(when));
}

/** Times to offer for a scene, the likeliest first, with what the less obvious ones mean. */
export function likelyTimes(script: Script, line = Infinity): { time: string; means: string; common: boolean }[] {
  const scenes = scenesIn(script).filter((scene) => script.lines.indexOf(scene.line) !== line);
  const follows = scenes.some((scene) => script.lines.indexOf(scene.line) < line);
  const before = timeBefore(script, line);
  const times = new Map<string, { means: string; common: boolean }>();
  const add = (time: string, means = "", common = true) => {
    if (!times.has(time)) times.set(time, { means, common });
  };
  if (before) add(before);
  for (const time of TIMES) add(time);
  if (follows) for (const [time, means] of Object.entries(CARRYING_ON)) add(time, means);
  for (const { heading } of scenes) {
    const { when } = readHeading(heading);
    if (when) add(when, "", when.length <= 12);
  }
  for (const [time, means] of Object.entries(OTHER_TIMES)) add(time, means, false);
  return [...times].map(([time, about]) => ({ time, ...about }));
}
