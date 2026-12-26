import { capitals } from "../fountain/names";

/**
 * Headings and names are written in capitals, which loses how she typed them. This remembers,
 * so that turning a line back into action gives her own words back, not shouted ones.
 */
const asTyped = new Map<string, string>();
const LIMIT = 200;

export function remember(shown: string, typed: string) {
  asTyped.delete(shown);
  asTyped.set(shown, typed);
  if (asTyped.size > LIMIT) asTyped.delete(asTyped.keys().next().value!);
}

export const typedAs = (shown: string) => asTyped.get(shown) ?? shown;

/** What she typed, after an edit that turned `before` into `after`. */
export function typedAfterEdit(before: string, after: string): string {
  const typed = typedAs(before);
  if (typed.length !== before.length) return after;
  const { start, endBefore, endAfter } = difference(before, after);
  return typed.slice(0, start) + after.slice(start, endAfter) + typed.slice(endBefore);
}

/** The one stretch where two texts differ. */
export function difference(before: string, after: string) {
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) start++;
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore--;
    endAfter--;
  }
  return { start, endBefore, endAfter };
}

/** A name in capitals, leaving anything in brackets after it as typed. */
export const capitalName = (text: string) =>
  text.trimStart().startsWith("@") ? text : text.replace(/\([^()]*\)?|[^()]+/g, (part) => (part.startsWith("(") ? part : capitals(part)));
