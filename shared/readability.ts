export function countSyllables(word: string): number {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (w.length <= 3) return 1;
  const trimmed = w.replace(/(?:[^laeiouy]es|[^laeiouytd]ed|[^laeiouy]e)$/, '').replace(/^y/, '');
  return Math.max(1, trimmed.match(/[aeiouy]{1,2}/g)?.length ?? 0);
}

/**
 * A sentence ends at punctuation, a blank line, or a line that is a heading or list item.
 * A single line break inside a paragraph does not end one, because OCR wraps lines.
 */
export function splitSentences(text: string): string[] {
  return text
    .replace(/\b(?:Mr|Mrs|Ms|Dr|St|Ave|No|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec)\./g, (m) => m.slice(0, -1))
    .split(/[.!?]+(?=\s|$)|\n\s*\n|\n(?=\s*(?:[-•*]|\d+\.)\s)|:\s*\n/)
    .filter((s) => /[a-z0-9]/i.test(s));
}

/** Flesch-Kincaid grade level, to one decimal. */
export function gradeLevel(text: string): number {
  const sentences = splitSentences(text);
  const words = sentences.join(' ').split(/\s+/).filter((w) => /[a-z0-9]/i.test(w));
  if (words.length === 0) return 0;
  const syllables = words.reduce((n, w) => n + countSyllables(w), 0);
  const grade = 0.39 * (words.length / sentences.length) + 11.8 * (syllables / words.length) - 15.59;
  return Math.round(Math.max(0, grade) * 10) / 10;
}
