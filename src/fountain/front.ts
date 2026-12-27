import { plain, styledRuns, type Range } from "./inline";
import { readList, writeList, type Entry as ListEntry, type List } from "./lists";
import { findAsides, parse, type Script } from "./parse";

export interface TitlePage {
  title: string;
  author: string;
  credit: string;
  /** Anything else on the title page, as written: contact details, a draft date. */
  other: string[];
}

export interface Change {
  from: number;
  to: number;
  insert: string;
}

interface Entry {
  key: string;
  value: string;
  from: number;
  to: number;
  text: string;
}

/** The `Key: value` entries of the title page, with the lines indented under them. */
function entriesOf(script: Script): Entry[] {
  const entries: Entry[] = [];
  for (const line of script.lines) {
    if (line.kind !== "title") break;
    const match = /^([^\s:][^:]*?)\s*:\s*(.*)$/.exec(line.text);
    const to = line.from + line.text.length;
    if (match) {
      entries.push({
        key: match[1]!.toLowerCase(),
        value: match[2]!,
        from: line.from,
        to,
        text: line.text,
      });
    } else if (entries.length) {
      const entry = entries.at(-1)!;
      entry.value = `${entry.value} ${line.text.trim()}`.trimStart();
      entry.text += `\n${line.text}`;
      entry.to = to;
    }
  }
  return entries;
}

const KEYS = { title: /^title$/, author: /^authors?$/, credit: /^credit$/ };

export function readTitlePage(script: Script): TitlePage {
  const entries = entriesOf(script);
  const value = (key: RegExp) =>
    plain(styledRuns(entries.find((entry) => key.test(entry.key))?.value ?? ""));
  return {
    title: value(KEYS.title),
    author: value(KEYS.author),
    credit: value(KEYS.credit),
    other: entries
      .filter((entry) => !Object.values(KEYS).some((key) => key.test(entry.key)))
      .map((entry) => entry.text),
  };
}

/**
 * The change to the text that sets the title or the author. The rest of the title page is left
 * exactly as it was, and a title page with nothing left on it goes, with its blank line.
 */
export function setTitlePage(text: string, key: "title" | "author", value: string): Change {
  const script = parse(text);
  const entries = entriesOf(script);
  const existing = entries.find((entry) => KEYS[key].test(entry.key));
  const label = key === "title" ? "Title" : "Author";
  if (existing) {
    if (value) return { from: existing.from, to: existing.to, insert: `${existing.text.slice(0, existing.text.indexOf(":"))}: ${value}` };
    const isOnly = entries.length === 1;
    return { from: existing.from, to: Math.min(text.length, existing.to + (isOnly ? 2 : 1)), insert: "" };
  }
  if (!value) return { from: 0, to: 0, insert: "" };
  if (!entries.length) return { from: 0, to: 0, insert: `${label}: ${value}\n\n` };
  if (key === "title") return { from: 0, to: 0, insert: `${label}: ${value}\n` };
  const after = entries.findLast((entry) => KEYS.title.test(entry.key) || KEYS.credit.test(entry.key));
  return after
    ? { from: after.to, to: after.to, insert: `\n${label}: ${value}` }
    : { from: 0, to: 0, insert: `${label}: ${value}\n` };
}

/** Where a list is. Normally right after the title page, but it's found if it has moved. */
const findList = ({ marker }: List, text: string): Range | undefined =>
  findAsides(text).find((range) => marker.test(text.slice(...range)));

export function readEntries(list: List, text: string): ListEntry[] {
  const range = findList(list, text);
  return range ? readList(list, text.slice(...range)) : [];
}

/** The change that writes a list, or takes it out when there is nothing left in it. */
export function setEntries(list: List, text: string, entries: readonly ListEntry[]): Change {
  const comment = writeList(list, entries);
  const range = findList(list, text);
  if (range) {
    const after = comment ? 0 : /^\n{0,2}/.exec(text.slice(range[1]))![0].length;
    return { from: range[0], to: range[1] + after, insert: comment };
  }
  if (!comment) return { from: 0, to: 0, insert: "" };
  const { lines, bodyLine } = parse(text);
  const at = lines[bodyLine]?.from ?? text.length;
  return { from: at, to: at, insert: `${comment}\n\n` };
}
