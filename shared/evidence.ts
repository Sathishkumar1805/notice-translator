import { findAmounts, findDates, findDeadlines, normalizeAmount, summaryText } from './extract';
import type { Item, Summary } from './schema';

/** A date without a year starts with "--"; it matches the same month and day in any year. */
const sameDate = (stated: string, inLetter: string) => (stated.startsWith('--') ? inLetter.endsWith(stated.slice(1)) : stated === inLetter);

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

const CONTACT = /[\w.+-]+@[\w-]+\.[\w.]+\w|\(?\b\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/g;

/** Dates, amounts and contacts the summary states that the letter does not. */
export function findInvented(originalText: string, summary: Summary): Item[] {
  const text = summaryText(summary);
  const dates = findDates(originalText).map((d) => d.value);
  const amounts = new Set(findAmounts(originalText).map((a) => a.value));
  // A figure with cents counts even without "$", as in a table on a bill.
  for (const m of originalText.matchAll(/(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d,])/g)) amounts.add(normalizeAmount(m[0]));

  const out = new Map<string, Item>();
  const add = (kind: Item['kind'], value: string, raw: string) => out.set(`${kind}|${value}`, { kind, value, raw });
  for (const d of findDates(text)) {
    // "March 5" is supported by "March 5, 2027"; a year the letter never gave is not.
    if (!dates.some((v) => sameDate(d.value, v))) add('date', d.value, d.raw);
  }
  for (const a of findAmounts(text)) if (!amounts.has(a.value)) add('amount', a.value, a.raw);
  for (const d of findDeadlines(text)) {
    if (!d.value.startsWith('within:')) continue;
    // Letters word time limits in many ways, so only the number has to be there.
    const n = Number(d.value.split(':')[1]);
    const word = WORDS[n - 1];
    if (!new RegExp(`\\b(?:${n}${word ? `|${word}` : ''})\\b`, 'i').test(originalText)) add('deadline', d.value, d.raw);
  }
  // A phone number or email address that is not in the letter could send the reader to the wrong place.
  const digits = (s: string) => s.replace(/\D/g, '');
  const letterContacts = originalText.match(CONTACT) ?? [];
  for (const c of text.match(CONTACT) ?? []) {
    const known = c.includes('@')
      ? originalText.toLowerCase().includes(c.toLowerCase())
      : letterContacts.some((l) => !l.includes('@') && digits(l) === digits(c));
    if (!known) add('contact', c, c);
  }
  return [...out.values()];
}

export type Range = [start: number, end: number];

function sentenceAround(text: string, from: number, to: number): Range {
  // A short line that does not run on, before a capital letter, is a heading or a greeting.
  const breaks = /[.!?](?=\s)|\n\s*\n|(?<=^.{0,50}[^a-z\n])\n(?=[A-Z])/gm;
  let start = 0;
  let end = text.length;
  for (const m of text.matchAll(breaks)) {
    const after = m.index + m[0].length;
    if (after <= from) start = after;
    else if (m.index >= to) {
      end = m[0].startsWith('\n') ? m.index : after;
      break;
    }
  }
  while (start < from && /\s/.test(text[start]!)) start++;
  return [start, end];
}

/**
 * The sentences of the letter that hold the same dates, amounts or contacts as one summary line.
 * Lines without any of these get no link: matching on wording alone could point to the wrong place.
 */
export function locate(originalText: string, line: string): Range[] {
  const dates = findDates(line).map((d) => d.value);
  const amounts = new Set(findAmounts(line).map((a) => a.value));
  const contacts = line.match(CONTACT) ?? [];
  const hits: Range[] = [
    ...findDates(originalText).filter((f) => dates.some((d) => sameDate(d, f.value))),
    ...findAmounts(originalText).filter((f) => amounts.has(f.value)),
  ]
    .map((f) => [f.index, f.index + f.raw.length]);
  for (const contact of contacts) {
    const at = originalText.indexOf(contact);
    if (at >= 0) hits.push([at, at + contact.length]);
  }
  const ranges = hits.map(([a, b]) => sentenceAround(originalText, a, b)).sort((a, b) => a[0] - b[0]);
  const merged: Range[] = [];
  for (const [a, b] of ranges) {
    const last = merged.at(-1);
    if (last && a <= last[1]) last[1] = Math.max(last[1], b);
    else merged.push([a, b]);
  }
  return merged;
}
