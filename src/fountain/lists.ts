import { nameKey, placeKey } from "./names";

/** One character or one place, with the two things she can say about it. */
export interface Entry {
  name: string;
  /** Who they are, or what the place is like. */
  about: string;
  /** Who plays them, or where the place is filmed. */
  by: string;
  /** Lines someone added to the comment by hand. Kept, so nothing is lost. */
  other: string[];
}

/** A list kept as a comment at the front of the `.fountain` file. */
export interface List {
  title: string;
  /** How its comment starts. */
  marker: RegExp;
  /** What each thing is called in the file. Changing these would lose track of older files. */
  labels: { about: string; by: string };
  /** What makes two names the same character, or the same place. */
  key: (name: string) => string;
}

export const CAST: List = {
  title: "Cast",
  marker: /^\/\*\s*cast\b[ \t]*(?:list)?[ \t]*(?=\n|\*\/)/i,
  labels: { about: "Who are they", by: "Played by" },
  key: nameKey,
};

export const LOCATIONS: List = {
  title: "Locations",
  marker: /^\/\*\s*locations\b[ \t]*(?:list)?[ \t]*(?=\n|\*\/)/i,
  labels: { about: "What is it like", by: "Filmed at" },
  key: placeKey,
};

export const LISTS = [CAST, LOCATIONS] as const;

// A comment ends at the first `*/`, so one typed in a box has to be written differently.
const encode = (text: string) => text.replace(/\*(\\*)\//g, "*\\$1/");
const decode = (text: string) => text.replace(/\*\\(\\*)\//g, "*$1/");

/** Reads a list out of its comment. Each block is a name, then what she typed. */
export function readList({ marker, labels }: List, comment: string): Entry[] {
  const inside = decode(comment.replace(marker, "").replace(/\n*\*\/$/, ""));
  const entries: Entry[] = [];
  const detail = new RegExp(`^\\s*(${labels.about}|${labels.by})\\s*[:?] ?(.*)$`, "i");
  for (const block of inside.split(/\n[ \t]*\n/)) {
    const [name, ...details] = block.split("\n").filter((line) => line.trim() !== "");
    if (name === undefined) continue;
    const entry: Entry = { name: name.trim(), about: "", by: "", other: [] };
    for (const line of details) {
      const match = detail.exec(line);
      if (!match) entry.other.push(line);
      else entry[match[1]!.toLowerCase() === labels.by.toLowerCase() ? "by" : "about"] = match[2]!;
    }
    entries.push(entry);
  }
  return entries;
}

/** Writes a list as a comment, or nothing at all when nothing in it has any details. */
export function writeList({ title, labels }: List, entries: readonly Entry[]): string {
  const blocks = entries
    .filter((entry) => hasDetails(entry) || entry.other.length)
    .map(({ name, about, by, other }) =>
      [name, about && `${labels.about}: ${about}`, by && `${labels.by}: ${by}`, ...other].filter(Boolean).join("\n"),
    );
  return blocks.length ? `/* ${title}\n\n${encode(blocks.join("\n\n"))}\n\n*/` : "";
}

/** The saved details for a name, however it's spaced. */
const entryFor = (list: List, entries: readonly Entry[], name: string) =>
  entries.find((entry) => list.key(entry.name) === list.key(name));

const hasDetails = (entry: Entry | undefined) => !!entry && !!(entry.about || entry.by);

/**
 * Everything in the script with its details, and anything that has details but no longer appears.
 * Those are kept, because a new name for somebody shouldn't lose what was typed about them.
 */
export function matchList(list: List, inScript: readonly { key: string; name: string }[], entries: readonly Entry[]) {
  const keys = new Set(inScript.map(({ key }) => key));
  return {
    now: inScript.map(({ name }) => {
      const { about = "", by = "" } = entryFor(list, entries, name) ?? {};
      return { name, about, by };
    }),
    gone: entries.filter((entry) => !keys.has(list.key(entry.name)) && (hasDetails(entry) || entry.other.length > 0)),
  };
}

export function editEntry(
  list: List,
  entries: readonly Entry[],
  name: string,
  details: Partial<Pick<Entry, "about" | "by">>,
): Entry[] {
  const entry = entryFor(list, entries, name);
  if (!entry) return [...entries, { name, about: "", by: "", other: [], ...details }];
  return entries.map((each) => (each === entry ? { ...each, ...details } : each));
}

/** Gives one name's details to another, which must have none of its own yet. */
export function moveEntry(list: List, entries: readonly Entry[], from: string, to: string): Entry[] {
  const [source, target] = [entryFor(list, entries, from), entryFor(list, entries, to)];
  if (!source || hasDetails(target)) return [...entries];
  const moved = { ...source, name: to, other: [...source.other, ...(target?.other ?? [])] };
  return entries.filter((each) => each !== target).map((each) => (each === source ? moved : each));
}

export const dropEntry = (list: List, entries: readonly Entry[], name: string) => {
  const entry = entryFor(list, entries, name);
  return entries.filter((each) => each !== entry);
};
