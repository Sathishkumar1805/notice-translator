import { describe, expect, it } from 'vitest';
import { extractItems, findAmounts, findDates, findDeadlines, findMissing } from '../shared/extract';
import { isEnglish } from '../shared/language';
import { chunkText, maskText, restore } from '../shared/mask';
import { countSyllables, gradeLevel } from '../shared/readability';
import type { Summary } from '../shared/schema';

const summary = (over: Partial<Summary> = {}): Summary => ({
  what_it_says: 'You owe a fee.', what_you_must_do: ['Pay it.'], deadline: null, amounts: [], agency_contact: null, ...over,
});

describe('extraction and normalization', () => {
  it.each(['$1,234.50', '$1234.5', '1,234.50 dollars'])('normalizes %s', (raw) => {
    expect(findAmounts(raw)[0]?.value).toBe('1234.50');
  });
  it.each(['March 5, 2027', 'Mar. 5, 2027', '5 March 2027', '03/05/2027', '3/5/27', '2027-03-05', 'March 5th, 2027'])(
    'normalizes %s', (raw) => expect(findDates(raw).map((d) => d.value)).toEqual(['2027-03-05']));
  it('ignores the verb "may" and impossible dates', () => {
    expect(findDates('you may 5 times; 13/45/2027')).toEqual([]);
  });
  it('finds relative and dated deadlines', () => {
    expect(findDeadlines('Reply within thirty (30) days. Pay by March 5, 2027.').map((d) => d.value))
      .toEqual(['within:30:day', '2027-03-05']);
  });
  it('reads number words and "the 1st of April"', () => {
    expect(findDeadlines('Reply within one month. Pay before the 1st of April, 2027.').map((d) => d.value))
      .toEqual(['within:1:month', '2027-04-01']);
  });
  it('lists each item once', () => {
    expect(extractItems('Pay $5 by 03/05/2027. The $5.00 is due March 5, 2027.').map((i) => i.kind))
      .toEqual(['deadline', 'amount']);
  });
});

describe('mismatch detection', () => {
  const original = 'Pay $1,234.50 by March 5, 2027. Appeal within 30 days.';
  it('passes when formats differ but values match', () => {
    const s = summary({ deadline: 'Pay by 2027-03-05. Appeal in 30 days.', amounts: ['1234.50'] });
    expect(findMissing(original, s).missing).toEqual([]);
  });
  it('flags each missing item', () => {
    const s = summary({ amounts: ['$1,234.00'] });
    expect(findMissing(original, s).missing.map((i) => i.value)).toEqual(['within:30:day', '2027-03-05', '1234.50']);
  });
});

describe('readability', () => {
  it('counts syllables', () => {
    expect(['cat', 'table', 'payment', 'information'].map(countSyllables)).toEqual([1, 2, 2, 4]);
  });
  it('matches the Flesch-Kincaid formula', () => {
    // 6 words, 1 sentence, 6 syllables: 0.39*6 + 11.8*1 - 15.59 is below zero.
    expect(gradeLevel('The cat sat on the mat.')).toBe(0);
    expect(gradeLevel('Applicants must submit documentation demonstrating eligibility.')).toBeGreaterThan(20);
  });
  it('does not end a sentence at a wrapped line', () => {
    expect(gradeLevel('You must send the form\nto the office today.')).toBe(gradeLevel('You must send the form to the office today.'));
  });
});

describe('masking and language', () => {
  it('replaces values, keeps dates and restores', () => {
    const text = 'Dear Ana Poe, call 555-010-0100. Ana Poe must pay by March 5, 2027.';
    const { masked, placeholders } = maskText(text, [
      { type: 'NAME', match: 'Ana Poe' }, { type: 'PHONE', match: '555-010-0100' }, { type: 'NAME', match: 'March 5, 2027' },
    ]);
    expect(masked).toBe('Dear [NAME_1], call [PHONE_1]. [NAME_1] must pay by March 5, 2027.');
    expect(restore(masked, placeholders)).toBe(text);
  });
  it('chunks long text without losing characters', () => {
    const text = 'word '.repeat(5000);
    const chunks = chunkText(text, 1000);
    expect(chunks.every((c) => c.length <= 1000)).toBe(true);
    expect(chunks.join('')).toBe(text);
  });
  it('detects English', () => {
    expect(isEnglish('Your payment is due. Please send the form to our office before the deadline.')).toBe(true);
    expect(isEnglish('Su pago está vencido. Envíe el formulario a nuestra oficina antes de la fecha límite.')).toBe(false);
  });
});
