import { detect } from 'tinyld';

// Words that are very common in English and rare elsewhere. The detector sometimes misjudges short letters.
const COMMON = new Set(['the', 'of', 'and', 'to', 'you', 'your', 'is', 'be', 'will', 'for', 'this', 'by', 'with', 'are', 'our']);

export function isEnglish(text: string): boolean {
  // Numbers and symbols carry no language signal.
  const words = text.replace(/[^\p{L}\s]/gu, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const sample = words.slice(0, 5000);
  if (detect(sample) === 'en') return true;
  const all = sample.split(' ');
  return all.length >= 20 && all.filter((w) => COMMON.has(w)).length / all.length >= 0.2;
}
