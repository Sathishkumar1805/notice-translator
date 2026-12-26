export type Range = [start: number, end: number];

// A sentence ends at punctuation (not after a common abbreviation), a blank line,
// or a short line that does not run on before a capital letter (a heading or a greeting).
const BREAKS = /(?<!\b(?:Mr|Mrs|Ms|Dr|St|Ave|No|Jan|Feb|Mar|Apr|Aug|Sept|Sep|Oct|Nov|Dec))[.!?](?=\s)|\n\s*\n|(?<=^.{0,50}[^a-z\n])\n(?=[A-Z])/gm;

/** Where each sentence of a text starts and ends, without surrounding space. */
export function sentenceRanges(text: string): Range[] {
  const cuts = [...text.matchAll(BREAKS)].map((m) => (m[0].startsWith('\n') ? m.index : m.index + m[0].length));
  const out: Range[] = [];
  let from = 0;
  for (const cut of [...cuts, text.length]) {
    const piece = text.slice(from, cut);
    const start = from + piece.length - piece.trimStart().length;
    const end = from + piece.trimEnd().length;
    if (end > start) out.push([start, end]);
    from = cut;
  }
  return out;
}

export const sentencesOf = (text: string): string[] => sentenceRanges(text).map(([a, b]) => text.slice(a, b));
