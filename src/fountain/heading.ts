import { capitals } from "./names";
import { SCENE } from "./parse";

export type Side = "INT" | "EXT" | "INT/EXT";

export interface Heading {
  side: Side;
  place: string;
  when: string;
}

/** The times on the buttons. A heading can still say anything. */
export const TIMES = ["DAY", "NIGHT", "MORNING", "EVENING"] as const;

const KNOWN_TIME =
  /^(?:(?:early|late|later that|the next|next|that|same)\s+)?(?:day|night|morning|afternoon|evening|dawn|dusk|sunrise|sunset|midnight|noon|midday|later|moments later|continuous|same time|same)$/i;

/** Takes a heading apart, whether it's `INT. KITCHEN - DAY` or `INT.KITCHEN.DAY`. */
export function readHeading(text: string): Heading {
  const words = text.trim().replace(/^\.(?=\S)/, "");
  const start = SCENE.exec(words)?.[0] ?? "";
  const side = /\/|^i.*e/i.test(start) ? "INT/EXT" : /^ext/i.test(start) ? "EXT" : "INT";
  const rest = words.slice(start.length).trim();
  const split = /^(.*?)\s*[-–—.,]+\s*([^-–—.,]+?)\s*\.?$/.exec(rest);
  const dashed = /^(.*\S)\s+[-–—]\s+(.+)$/.exec(rest);
  if (split && KNOWN_TIME.test(split[2]!)) return { side, place: split[1]!, when: split[2]! };
  if (dashed) return { side, place: dashed[1]!, when: dashed[2]! };
  return { side, place: rest, when: "" };
}

export function writeHeading({ side, place, when }: Heading): string {
  const start = side === "INT/EXT" ? "INT./EXT." : `${side}.`;
  const tidy = (text: string) => capitals(text.replace(/\s+/g, " ").trim());
  return `${start} ${tidy(place)}${when.trim() ? ` - ${tidy(when)}` : ""}`;
}
