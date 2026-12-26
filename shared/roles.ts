import { workedDates } from './dates';
import { findAmounts, findDates, findDeadlines, summaryText } from './extract';
import { splitSentences } from './readability';
import type { Summary } from './schema';

const FEE = /\b(fees?|penalt(?:y|ies)|fines?|late|surcharge)\b/i;
const dated = (text: string) => findDeadlines(text).filter((d) => /^\d{4}-/.test(d.value));
const cue = (text: string, index: number) => text.slice(Math.max(0, index - 25), index).toLowerCase();

/**
 * Figures that are in the letter but given a different job by the summary: another date as the deadline,
 * "after" for "by", or a fee the letter does not call a fee. Returns messages for the reader.
 */
export function findMixups(originalText: string, summary: Summary): string[] {
  const out = new Set<string>();
  const text = summaryText(summary);
  const deadlines = new Set(dated(originalText).map((d) => d.value));
  const counted = workedDates(originalText).map((w) => w.date);
  if (deadlines.size) {
    for (const date of counted) deadlines.add(date);
    // In "within 30 days of January 20" the date is where the count starts, not the deadline.
    const isStart = (from: string, index: number) => /\b(?:days?|weeks?|months?)\s+(?:of|from|after)\s+$/i.test(from.slice(0, index));
    const field = summary.deadline ?? '';
    const claimed = [
      ...dated(text).filter((d) => !isStart(text, d.index)),
      ...findDates(field).filter((d) => !isStart(field, d.index)),
    ];
    for (const d of claimed) if (!deadlines.has(d.value)) out.add(`Your letter does not give ${d.raw} as the deadline.`);
  }

  const letterDates = findDates(originalText);
  for (const d of findDates(text)) {
    const inLetter = letterDates.filter((l) => l.value === d.value);
    if (!inLetter.length) continue;
    const saysAfter = /\bafter\s+(?:the\s+)?$/.test(cue(text, d.index));
    if (saysAfter && !inLetter.some((l) => /\bafter\b/.test(cue(originalText, l.index))))
      out.add(`The summary says "after ${d.raw}". Your letter does not say "after".`);
  }

  // A counted date is not printed in the letter, so "after" needs its own check.
  if (!/\b(after which|after that|thereafter)\b/i.test(originalText))
    for (const d of findDates(text))
      if (counted.includes(d.value) && !letterDates.some((l) => l.value === d.value) && /\bafter\s+(?:the\s+)?$/.test(cue(text, d.index)))
        out.add(`The summary says "after ${d.raw}". Your letter does not say "after".`);

  const sentences = splitSentences(originalText);
  const calledFee = (value: string) => sentences.some((s) => FEE.test(s) && findAmounts(s).some((a) => a.value === value));
  for (const line of splitSentences(text)) {
    const amounts = findAmounts(line);
    // With two amounts in one line it is not clear which one the word belongs to.
    if (amounts.length !== 1 || !FEE.test(line)) continue;
    const { value, raw } = amounts[0]!;
    if (findAmounts(originalText).some((a) => a.value === value) && !calledFee(value))
      out.add(`The summary calls ${raw} a fee or fine. Your letter does not.`);
  }
  return [...out];
}
