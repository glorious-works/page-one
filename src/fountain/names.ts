/** `CONT'D` in the spellings people use, with any kind of apostrophe. */
const CONTINUED = /\(\s*cont(?:['’‘`]?d|inued)?\.?\s*\)/i;

export interface Cue {
  /** The name as it should be shown: spacing tidied, brackets and marks removed. */
  name: string;
  /** What makes two cues the same character, whatever the spacing or kind of apostrophe. */
  key: string;
  /** Anything in brackets after the name, such as `(V.O.)`, without a `(CONT'D)`. */
  extensions: string[];
  /** The file already says `(CONT'D)`, so it must not be added again. */
  saysContinued: boolean;
  /** Ends in `^`: spoken at the same time as the speech before. */
  together: boolean;
}

/** Capitals the way British English makes them. */
export const capitals = (text: string) => text.toLocaleUpperCase("en-GB");

export const nameKey = (name: string) =>
  capitals(name.replace(/[’‘`]/g, "'").replace(/\s+/g, " ").trim());

/** What makes two places the same: the kitchen is KITCHEN, whatever the spacing or full stop. */
export const placeKey = (place: string) =>
  nameKey(place)
    .replace(/^THE /, "")
    .replace(/[\s.,]+$/, "");

/** Reads a character line, such as `ROBOT  2 (V.O.) ^`. */
export function readCue(text: string): Cue {
  let rest = text.trim();
  const together = rest.endsWith("^");
  if (together) rest = rest.replace(/[\s^]+$/, "");
  const forced = rest.startsWith("@");
  if (forced) rest = rest.slice(1);
  const brackets = rest.match(/\([^()]*\)?/g) ?? [];
  const bare = rest.replace(/\([^()]*\)?/g, " ").replace(/\s+/g, " ").trim();
  return {
    name: forced ? bare : capitals(bare),
    key: nameKey(bare),
    extensions: brackets.filter((b) => !CONTINUED.test(b)).map((b) => b.replace(/\s+/g, " ")),
    saysContinued: brackets.some((b) => CONTINUED.test(b)),
    together,
  };
}

/** All capitals with at least one letter, ignoring anything in brackets. */
export function looksLikeCue(text: string): boolean {
  const bare = text.replace(/\([^()]*\)?/g, " ").replace(/\^\s*$/, "");
  return /\p{L}/u.test(bare) && bare === capitals(bare) && !/^\s*\(/.test(text);
}
