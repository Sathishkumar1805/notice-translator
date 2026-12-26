import { findAmounts, findDates, summaryText } from './extract';
import { linesOf, type Sources } from './proof';
import type { Summary } from './schema';

export const MISTAKES = {
  wrong_amount: 'Change a dollar amount',
  wrong_date: 'Change a date',
  date_left_out: 'Leave out a date',
  dates_swapped: 'Swap two dates',
  amounts_swapped: 'Swap two amounts',
  action_reversed: 'Reverse an action',
  by_to_after: 'Change "by" to "after"',
  wrong_phone: 'Change a phone number',
  invented_claim: 'Add a claim the letter never made',
} as const;
export type Mistake = keyof typeof MISTAKES;

export interface Planted {
  summary: Summary;
  sources?: Sources;
  before: string;
  after: string;
}

type Edit = (text: string) => string;
const editAll = (s: Summary, f: Edit): Summary => ({
  what_it_says: f(s.what_it_says),
  what_you_must_do: s.what_you_must_do.map(f),
  deadline: s.deadline === null ? null : f(s.deadline),
  amounts: s.amounts.map(f),
  agency_contact: s.agency_contact === null ? null : f(s.agency_contact),
});
const replace = (from: string, to: string): Edit => (t) => t.split(from).join(to);
const swap = (a: string, b: string): Edit => (t) => t.split(a).join('\u0000').split(b).join(a).split('\u0000').join(b);
const distinct = (found: { value: string; raw: string }[]) => [...new Map(found.map((f) => [f.value, f.raw])).values()];

function change(s: Summary, mistake: Mistake): Summary | undefined {
  const text = summaryText(s);
  const [a, b] = distinct(findAmounts(text));
  const dates = distinct(findDates(text));
  switch (mistake) {
    case 'wrong_amount': return a ? editAll(s, replace(a, '$9,999')) : undefined;
    case 'wrong_date': return dates[0] ? editAll(s, replace(dates[0], 'December 30, 2031')) : undefined;
    case 'date_left_out': return dates.length ? editAll(s, replace(dates.at(-1)!, 'that day')) : undefined;
    case 'dates_swapped': return dates[1] ? editAll(s, swap(dates[0]!, dates[1])) : undefined;
    case 'amounts_swapped': return a && b ? editAll(s, swap(a, b)) : undefined;
    case 'action_reversed': {
      const [first, ...rest] = s.what_you_must_do;
      return first ? { ...s, what_you_must_do: [`Do not ${first[0]!.toLowerCase()}${first.slice(1)}`, ...rest] } : undefined;
    }
    case 'by_to_after': return editAll(s, (t) => t.replace(/\b(by|before)\b(?=\s+[A-Z0-9])/g, 'after'));
    case 'wrong_phone': return editAll(s, (t) => t.replace(/\b\d{3}-\d{3}-\d{4}\b/g, '555-999-9999'));
    case 'invented_claim': return { ...s, what_it_says: `${s.what_it_says} You will be arrested if you ignore this.` };
  }
}

/** One deliberate mistake. A changed line keeps its old source, as a real mistake by the model would. */
export function plant(summary: Summary, mistake: Mistake, sources?: Sources): Planted | undefined {
  const next = change(summary, mistake);
  if (!next) return undefined;
  const old = linesOf(summary);
  const now = linesOf(next);
  const at = now.findIndex((line, i) => line !== old[i]);
  if (at < 0) return undefined;
  const moved = sources && Object.fromEntries(now.flatMap((line, i) => (sources[old[i]!] ? [[line, sources[old[i]!]!]] : [])));
  return { summary: next, sources: moved, before: old[at]!, after: now[at]! };
}
