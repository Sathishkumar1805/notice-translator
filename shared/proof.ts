import { workedDates, type Worked } from './dates';
import { locate, sameDate } from './evidence';
import { findAmounts, findDates, normalizeAmount } from './extract';
import type { Summary } from './schema';
import type { Range } from './sentences';

/** For each summary line, the sentences of the letter the model says it came from. */
export type Sources = Record<string, string[]>;

export const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+\w|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g;

export const linesOf = (s: Summary): string[] =>
  [s.what_it_says, ...s.what_you_must_do, s.deadline, ...s.amounts, s.agency_contact].filter((l): l is string => !!l);

/**
 * Are all the dates, amounts and contacts of the line in the sentences the model named for it?
 * A line with no source makes no claim about where it came from, so there is nothing to disprove.
 */
export function isBacked(line: string, quotes: string[] | undefined, worked: Worked[] = []): boolean {
  if (!quotes?.length) return true;
  const text = quotes.join('\n');
  const squash = (s: string) => s.replace(/\s+/g, ' ');
  const dates = [
    ...findDates(text).map((d) => d.value),
    // A counted date is backed by the sentence that gives the time limit.
    ...worked.filter((w) => squash(text).includes(squash(w.phrase))).map((w) => w.date),
  ];
  const amounts = new Set(findAmounts(text).map((a) => a.value));
  for (const m of text.matchAll(/(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d,])/g)) amounts.add(normalizeAmount(m[0]));
  const digits = (s: string) => s.replace(/\D/g, '');
  const contacts = text.match(CONTACT) ?? [];
  return (
    findDates(line).every((d) => dates.some((v) => sameDate(d.value, v))) &&
    findAmounts(line).every((a) => amounts.has(a.value)) &&
    (line.match(CONTACT) ?? []).every((c) =>
      contacts.some((k) => (c.includes('@') ? k.toLowerCase() === c.toLowerCase() : digits(k) === digits(c))),
    )
  );
}

/** What to highlight for a line, and whether its source sentences hold its figures. */
export function proofOf(originalText: string, line: string, sources: Sources | undefined): { ranges: Range[]; backed: boolean } {
  if (!sources) return { ranges: locate(originalText, line), backed: true };
  const quotes = sources[line];
  const backed = isBacked(line, quotes, workedDates(originalText));
  const hits: Range[] = (quotes ?? []).flatMap((q) => {
    const at = originalText.indexOf(q);
    return at < 0 ? [] : [[at, at + q.length] as Range];
  });
  // A wrong or missing source: also show where the figures really are.
  if (!backed || !quotes?.length) hits.push(...locate(originalText, line));
  const merged: Range[] = [];
  for (const [a, b] of hits.sort((x, y) => x[0] - y[0])) {
    const last = merged.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return { ranges: merged, backed };
}
