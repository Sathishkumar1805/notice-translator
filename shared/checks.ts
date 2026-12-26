import { findInvented } from './evidence';
import { findMissing } from './extract';
import { isBacked, linesOf, type Sources } from './proof';
import { findMixups } from './roles';
import type { Summary } from './schema';

/** Every warning the code checks raise for a summary, as sentences for the reader. */
export function codeFlags(originalText: string, summary: Summary, sources?: Sources): string[] {
  return [
    ...findMissing(originalText, summary).missing.map((i) => `Left out: ${i.raw}`),
    ...findInvented(originalText, summary).map((i) => `Not in your letter: ${i.raw}`),
    ...findMixups(originalText, summary),
    ...(sources ? linesOf(summary).filter((l) => !isBacked(l, sources[l])).map((l) => `The source sentence does not match: ${l}`) : []),
  ];
}
