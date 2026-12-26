import type { Item, Summary } from './schema';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
const MONTH =
  '(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|June?|July?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)';

const DATE_PATTERNS = [
  `\\b(?<mName>${MONTH})\\.?\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?(?:\\s*,\\s*|\\s+)(?<y>\\d{4})\\b`,
  `\\b(?<d>\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(?<mName>${MONTH})\\.?,?\\s+(?<y>\\d{4})\\b`,
  `\\b(?<y>\\d{4})-(?<m>\\d{1,2})-(?<d>\\d{1,2})\\b`,
  `\\b(?<m>\\d{1,2})/(?<d>\\d{1,2})/(?<y>\\d{4}|\\d{2})\\b`,
  // A date without a year, such as "March 5". Checked last so full dates win.
  `\\b(?<mName>${MONTH})\\.?\\s+(?<d>\\d{1,2})(?:st|nd|rd|th)?\\b(?!\\s*,?\\s*\\d)`,
];

const pad = (n: number) => String(n).padStart(2, '0');

interface Found {
  value: string;
  raw: string;
  index: number;
}

export function findDates(text: string): Found[] {
  const out: Found[] = [];
  let rest = text;
  for (const source of DATE_PATTERNS) {
    // "May" must be capitalized, so the verb "may 5 people" is not a date.
    for (const match of rest.matchAll(new RegExp(source, 'gi'))) {
      const g = match.groups ?? {};
      if (g.mName === 'may') continue;
      const month = g.mName ? MONTHS.findIndex((m) => m.startsWith(g.mName!.slice(0, 3).toLowerCase())) + 1 : Number(g.m);
      const day = Number(g.d);
      if (month < 1 || month > 12 || day < 1 || day > 31) continue;
      const year = g.y ? (g.y.length === 2 ? `20${g.y}` : g.y) : '-';
      out.push({ value: `${year}-${pad(month)}-${pad(day)}`, raw: match[0], index: match.index });
    }
    // Blank out what matched so a later, looser pattern cannot match it again.
    for (const f of out) rest = rest.slice(0, f.index) + ' '.repeat(f.raw.length) + rest.slice(f.index + f.raw.length);
  }
  return out.sort((a, b) => a.index - b.index);
}

export const normalizeAmount = (raw: string): string => Number(raw.replace(/[$,\s]|dollars?|USD/gi, '')).toFixed(2);

const NUMBER = '\\d{1,3}(?:,\\d{3})+(?:\\.\\d+)?|\\d+(?:\\.\\d+)?';
const AMOUNT = new RegExp(`\\$\\s?(?:${NUMBER})|\\b(?:${NUMBER})\\s?(?:dollars?|USD)\\b`, 'gi');

const SMALL = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen'];
const TENS = ['twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const NUMBER_WORD = `(?:${[...TENS, 'hundred', 'thousand', ...[...SMALL].reverse()].join('|')})`;
// An amount written out, such as "one hundred and twenty-five dollars".
const SPELLED = new RegExp(`\\b${NUMBER_WORD}(?:(?:\\s+and\\s+|[\\s-]+)${NUMBER_WORD})*\\s+dollars?\\b`, 'gi');

function spelledValue(words: string): number {
  let total = 0;
  let group = 0;
  for (const word of words.toLowerCase().split(/[\s-]+/)) {
    if (word === 'hundred') group = (group || 1) * 100;
    else if (word === 'thousand') {
      total += (group || 1) * 1000;
      group = 0;
    } else group += SMALL.indexOf(word) + 1 || (TENS.indexOf(word) >= 0 ? (TENS.indexOf(word) + 2) * 10 : 0);
  }
  return total + group;
}

export function findAmounts(text: string): Found[] {
  const figures = [...text.matchAll(AMOUNT)].map((m) => ({ value: normalizeAmount(m[0]), raw: m[0], index: m.index }));
  const spelled = [...text.matchAll(SPELLED)].map((m) => ({ value: spelledValue(m[0]).toFixed(2), raw: m[0], index: m.index }));
  return [...figures, ...spelled].sort((a, b) => a.index - b.index);
}

const WITHIN =
  /\b(?:within|in|no\s+later\s+than|you\s+have|have)\s+(?:[a-z-]+\s+\()?(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten)\)?\s+(?:calendar\s+|business\s+|working\s+)?(day|week|month)s?\b/gi;
const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const BY = /\b(?:by|before|no\s+later\s+than|not\s+later\s+than|due(?:\s+date)?(?:\s+is|\s+on)?:?|deadline(?:\s+is)?:?|until)\s+(?:on\s+)?(?:the\s+)?$/i;

export function findDeadlines(text: string): Found[] {
  const relative = [...text.matchAll(WITHIN)].map((m) => ({
    value: `within:${Number(m[1]) || WORDS.indexOf(m[1]!.toLowerCase()) + 1}:${m[2]!.toLowerCase()}`,
    raw: m[0],
    index: m.index,
  }));
  const dated = findDates(text).filter((d) => BY.test(text.slice(Math.max(0, d.index - 40), d.index)));
  return [...relative, ...dated];
}

export function extractItems(text: string): Item[] {
  const deadlines = findDeadlines(text);
  const deadlineValues = new Set(deadlines.map((d) => d.value));
  const items: Item[] = [
    ...deadlines.map((f) => ({ kind: 'deadline' as const, value: f.value, raw: f.raw })),
    ...findDates(text)
      .filter((f) => !deadlineValues.has(f.value))
      .map((f) => ({ kind: 'date' as const, value: f.value, raw: f.raw })),
    ...findAmounts(text).map((f) => ({ kind: 'amount' as const, value: f.value, raw: f.raw })),
  ];
  const seen = new Set<string>();
  return items.filter((i) => !seen.has(`${i.kind}|${i.value}`) && !!seen.add(`${i.kind}|${i.value}`));
}

export function summaryText(s: Summary): string {
  return [s.what_it_says, ...s.what_you_must_do, s.deadline ?? '', ...s.amounts, s.agency_contact ?? '']
    .filter(Boolean)
    .map((part) => part.trim().replace(/([^.!?])$/, '$1.'))
    .join('\n');
}

/** Items from the original text that the summary does not contain. */
export function findMissing(originalText: string, summary: Summary): { found: Item[]; missing: Item[] } {
  const text = summaryText(summary);
  const dates = new Set(findDates(text).map((d) => d.value));
  const within = new Set(findDeadlines(text).map((d) => d.value));
  const amounts = new Set(findAmounts(text).map((a) => a.value));
  // In the amounts field, and as figures with cents, a number counts without "$".
  for (const entry of summary.amounts)
    for (const m of entry.matchAll(new RegExp(NUMBER, 'g'))) amounts.add(normalizeAmount(m[0]));
  for (const m of text.matchAll(/(?<![\d,.])(?:\d{1,3}(?:,\d{3})+|\d+)\.\d{2}(?![\d,])/g)) amounts.add(normalizeAmount(m[0]));

  const found = extractItems(originalText);
  const missing = found.filter((item) => {
    if (item.kind === 'amount') return !amounts.has(item.value);
    if (item.value.startsWith('within:')) return !within.has(item.value);
    return !dates.has(item.value);
  });
  return { found, missing };
}
