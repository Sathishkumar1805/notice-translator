import { extractItems } from './extract';

/** "$31 6.00" is one amount that the text reader split in two. */
export const joinSplitAmounts = (text: string): string => text.replace(/(\$ ?\d{1,3}(?:,\d{3})*) (?=\d{0,2}\.\d{2}(?!\d))/g, '$1');

/** Figures found in one reading of a photo but not the other, as written. */
export function disagreements(first: string, second: string): string[] {
  const a = extractItems(first);
  const b = extractItems(second);
  const onlyIn = (from: typeof a, other: typeof a) => from.filter((i) => !other.some((o) => o.value === i.value)).map((i) => i.raw);
  return [...new Set([...onlyIn(a, b), ...onlyIn(b, a)])].map((raw) => raw.replace(/\s+/g, ' '));
}
