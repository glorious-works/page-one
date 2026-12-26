import { nameKey } from "./names";

/** How the comment that holds the cast list starts, in the `.fountain` file. */
export const CAST_MARKER = /^\/\*\s*cast\b[ \t]*(?:list)?[ \t]*(?=\n|\*\/)/i;

export interface CastEntry {
  name: string;
  who: string;
  playedBy: string;
  /** Lines someone added to the comment by hand. Kept, so nothing is lost. */
  other: string[];
}

const LABELS = { who: "Who are they", playedBy: "Played by" } as const;

// A comment ends at the first `*/`, so one typed in a box has to be written differently.
const encode = (text: string) => text.replace(/\*(\\*)\//g, "*\\$1/");
const decode = (text: string) => text.replace(/\*\\(\\*)\//g, "*$1/");

/** Reads the cast list out of its comment. Each block is a name, then what she typed. */
export function readCast(comment: string): CastEntry[] {
  const inside = decode(comment.replace(CAST_MARKER, "").replace(/\n*\*\/$/, ""));
  const entries: CastEntry[] = [];
  for (const block of inside.split(/\n[ \t]*\n/)) {
    const [name, ...details] = block.split("\n").filter((line) => line.trim() !== "");
    if (name === undefined) continue;
    const entry: CastEntry = { name: name.trim(), who: "", playedBy: "", other: [] };
    for (const line of details) {
      const match = /^\s*(who are they|played by)\s*[:?] ?(.*)$/i.exec(line);
      if (!match) entry.other.push(line);
      else entry[/^who/i.test(match[1]!) ? "who" : "playedBy"] = match[2]!;
    }
    entries.push(entry);
  }
  return entries;
}

/** Writes the cast list as a comment, or nothing at all when nobody has any details. */
export function writeCast(entries: readonly CastEntry[]): string {
  const blocks = entries
    .filter((entry) => entry.who || entry.playedBy || entry.other.length)
    .map((entry) =>
      [
        entry.name,
        entry.who && `${LABELS.who}: ${entry.who}`,
        entry.playedBy && `${LABELS.playedBy}: ${entry.playedBy}`,
        ...entry.other,
      ]
        .filter(Boolean)
        .join("\n"),
    );
  return blocks.length ? `/* Cast\n\n${encode(blocks.join("\n\n"))}\n\n*/` : "";
}

/** The saved details for a character, however their name is spaced. */
export const castFor = (entries: readonly CastEntry[], name: string) =>
  entries.find((entry) => nameKey(entry.name) === nameKey(name));
