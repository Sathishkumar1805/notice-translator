import { findDates } from './extract';

/** A date the letter gives only as a time limit, counted by code. */
export interface Worked {
  /** ISO date. */
  date: string;
  /** The time limit as the letter words it, such as "within 14 days". */
  phrase: string;
  count: number;
  unit: 'day' | 'week' | 'month';
  /** The date the count starts from, as the letter prints it. */
  from: string;
  /** The letter does not say where the count starts; the date on the letter was used. */
  assumed: boolean;
}

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const LIMIT =
  /\b(?:within|in|no\s+later\s+than|you\s+have|have)\s+(?:[a-z-]+\s+\()?(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\)?\s+(?:calendar\s+)?(day|week|month)s?\b/gi;
const THIS_LETTER =
  /^(?:the\s+)?(?:date\s+(?:of|on|printed\s+on|shown\s+on)\s+)?(?:(?:this|the)\s+(?:notice|notification|letter|citation|bill|statement|decision)(?:\s+date)?\b|the\s+date\s+above)/i;
/** The count starts on a day the letter cannot know. */
const UNKNOWN_START = /\b(?:receipt|receiv\w*|serv(?:ice|ed)\s+(?:of|on)|deliver\w*|postmark\w*)\b/i;

/** The date of the letter itself: labelled as such, or alone on a line near the top. */
export function noticeDate(text: string): { value: string; raw: string; index: number } | undefined {
  const full = findDates(text).filter((d) => /^\d{4}-/.test(d.value));
  return (
    full.find((d) => /(?:\bdated|\bdate(?:\s+of\s+(?:issu\w+|notice))?\s*:|\bdate\s+of\s+issu\w+|\bnotice\s+date|\bissued(?:\s+on)?)\s*:?\s*$/i.test(text.slice(Math.max(0, d.index - 30), d.index))) ??
    full.find((d) => {
      const before = text.slice(0, d.index);
      const rest = text.slice(d.index + d.raw.length);
      return before.split('\n').length <= 4 && /(?:^|\n)\s*$/.test(before) && /^\s*(?:\n|$)/.test(rest);
    })
  );
}

function add(iso: string, count: number, unit: Worked['unit']): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  if (unit === 'month') {
    // January 31 plus one month is the last day of February.
    const last = new Date(Date.UTC(y, m - 1 + count + 1, 0)).getUTCDate();
    return new Date(Date.UTC(y, m - 1 + count, Math.min(d, last))).toISOString().slice(0, 10);
  }
  return new Date(Date.UTC(y, m - 1, d + count * (unit === 'week' ? 7 : 1))).toISOString().slice(0, 10);
}

/**
 * Dates for the time limits in a letter. Business days are left alone (holidays are unknown),
 * and so is a count that starts when the letter is received.
 */
export function workedDates(text: string): Worked[] {
  const issued = noticeDate(text);
  const out = new Map<string, Worked>();
  for (const match of text.matchAll(LIMIT)) {
    const count = Number(match[1]) || WORDS.indexOf(match[1]!.toLowerCase()) + 1;
    const unit = match[2]!.toLowerCase() as Worked['unit'];
    const rest = text.slice(match.index + match[0].length).split(/[.;!?](?:\s|$)/)[0]!.replace(/\s+/g, ' ').trim();
    if (UNKNOWN_START.test(rest)) continue;

    let start = issued;
    let assumed = true;
    const of = /^(?:of|from|after|following)\s+(.*)$/i.exec(rest)?.[1];
    if (of !== undefined && !/^which\b/i.test(of)) {
      const stated = findDates(of.replace(/^(?:the\s+)?(?:date\s+of\s+)?/i, ''))[0];
      if (stated && stated.index === 0 && /^\d{4}-/.test(stated.value)) start = stated;
      else if (!THIS_LETTER.test(of)) continue;
      assumed = false;
    }
    if (!start) continue;
    const date = add(start.value, count, unit);
    out.set(date, { date, phrase: match[0], count, unit, from: start.raw, assumed });
  }
  return [...out.values()];
}

export const longDate = (iso: string): string =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

export const explain = (w: Worked): string => `${w.count} ${w.unit}${w.count === 1 ? '' : 's'} after ${w.from} is ${longDate(w.date)}.`;
