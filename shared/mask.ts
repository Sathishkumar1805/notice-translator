import { findAmounts, findDates } from './extract';

export const PII_TYPES = [
  'NAME', 'ADDRESS', 'EMAIL', 'PHONE', 'US_SOCIAL_SECURITY_NUMBER', 'US_BANK_ACCOUNT_NUMBER',
  'US_BANK_ROUTING_NUMBER', 'CREDIT_DEBIT_CARD_NUMBER', 'DRIVER_ID', 'US_PASSPORT_NUMBER',
  'US_INDIVIDUAL_TAX_IDENTIFICATION_NUMBER',
] as const;

export interface PiiMatch {
  type: string;
  match: string;
}
export type Placeholders = Record<string, string>;

export const CHUNK_CHARS = 10_000;

/** Split at paragraph, line or word boundaries so no chunk exceeds the limit. */
export function chunkText(text: string, max = CHUNK_CHARS): string[] {
  const chunks: string[] = [];
  let rest = text;
  while (rest.length > max) {
    const head = rest.slice(0, max);
    const cut = [head.lastIndexOf('\n\n'), head.lastIndexOf('\n'), head.lastIndexOf(' ')].find((i) => i > max / 2) ?? max;
    chunks.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  chunks.push(rest);
  return chunks;
}

export function maskText(text: string, matches: PiiMatch[]): { masked: string; placeholders: Placeholders } {
  const placeholders: Placeholders = {};
  const counts: Record<string, number> = {};
  let masked = text;
  // Longest first, so a full name is replaced before a first name inside it.
  for (const { type, match } of [...matches].sort((a, b) => b.match.length - a.match.length)) {
    const value = match.trim();
    if (value.length < 2 || !masked.includes(value)) continue;
    // Never hide a date or amount: the checks and the reader need them.
    const isDateOrAmount = [...findDates(value), ...findAmounts(value)].some((f) => f.raw === value);
    if (isDateOrAmount) continue;
    const label = type.replace(/^US_/, '');
    const key = `[${label}_${(counts[label] = (counts[label] ?? 0) + 1)}]`;
    placeholders[key] = value;
    masked = masked.split(value).join(key);
  }
  return { masked, placeholders };
}

export const restore = (text: string, placeholders: Placeholders): string =>
  text.replace(/\[[A-Z_]+_\d+\]/g, (key) => placeholders[key] ?? key);
