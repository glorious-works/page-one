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

const hasDetails = (entry: CastEntry | undefined) => !!entry && !!(entry.who || entry.playedBy);

/**
 * Everyone in the script with their details, and anyone who has details but no longer appears.
 * Those are kept, because renaming a character shouldn't lose what was typed about them.
 */
export function castOf(characters: readonly { key: string; name: string }[], entries: readonly CastEntry[]) {
  const keys = new Set(characters.map(({ key }) => key));
  return {
    cast: characters.map(({ name }) => {
      const { who = "", playedBy = "" } = castFor(entries, name) ?? {};
      return { name, who, playedBy };
    }),
    gone: entries.filter((entry) => !keys.has(nameKey(entry.name)) && (hasDetails(entry) || entry.other.length > 0)),
  };
}

export function editCast(
  entries: readonly CastEntry[],
  name: string,
  details: Partial<Pick<CastEntry, "who" | "playedBy">>,
): CastEntry[] {
  const entry = castFor(entries, name);
  if (!entry) return [...entries, { name, who: "", playedBy: "", other: [], ...details }];
  return entries.map((each) => (each === entry ? { ...each, ...details } : each));
}

/** Gives one character's details to another, who must have none of their own yet. */
export function moveCast(entries: readonly CastEntry[], from: string, to: string): CastEntry[] {
  const [source, target] = [castFor(entries, from), castFor(entries, to)];
  if (!source || hasDetails(target)) return [...entries];
  const moved = { ...source, name: to, other: [...source.other, ...(target?.other ?? [])] };
  return entries.filter((each) => each !== target).map((each) => (each === source ? moved : each));
}

export const dropFromCast = (entries: readonly CastEntry[], name: string) => {
  const entry = castFor(entries, name);
  return entries.filter((each) => each !== entry);
};
