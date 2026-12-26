import { describe, expect, it } from 'vitest';
import { codeFlags } from '../shared/checks';
import { findInvented } from '../shared/evidence';
import { plant } from '../shared/mistakes';
import { proofOf } from '../shared/proof';
import { parseReply, restoreReply, userPrompt } from '../shared/summarize';
import { findMixups } from '../shared/roles';
import type { Summary } from '../shared/schema';
import { claimsOf, doubtedClaims, remask } from '../shared/verify';

const letter = 'Pay $184.50 by March 5, 2027. Service ends April 1, 2027. A late fee of $45.00 applies. Call 555-010-0142.';
const summary = (over: Partial<Summary>): Summary => ({
  what_it_says: 'A bill.', what_you_must_do: [], deadline: null, amounts: [], agency_contact: null, ...over,
});

describe('contacts', () => {
  it('flags a phone number that is not in the letter', () => {
    expect(findInvented(letter, summary({ agency_contact: '555-999-9999' })).map((i) => i.kind)).toEqual(['contact']);
    expect(findInvented(letter, summary({ agency_contact: '(555) 010-0142' }))).toEqual([]);
  });
});

describe('mix-ups', () => {
  it('is quiet for a faithful summary', () => {
    const s = summary({ what_you_must_do: ['Pay $184.50 before March 5, 2027.'], deadline: 'March 5, 2027', amounts: ['$45.00 late fee'] });
    expect(findMixups(letter, s)).toEqual([]);
  });
  it('flags another date as the deadline, "after" for "by", and a fee that is not one', () => {
    expect(findMixups(letter, summary({ deadline: 'April 1, 2027' }))[0]).toContain('April 1, 2027');
    expect(findMixups(letter, summary({ what_you_must_do: ['Pay after March 5, 2027.'] }))[0]).toContain('after March 5');
    expect(findMixups(letter, summary({ amounts: ['A $184.50 late fee'] }))[0]).toContain('$184.50');
  });
});

describe('second reading', () => {
  it('keeps personal details out of the claims and returns only the claims', () => {
    const [claim] = claimsOf(summary({ what_it_says: 'Jordan Sample owes money.' })).map((c) => remask(c, { '[NAME_1]': 'Jordan Sample' }));
    expect(claim).toBe('[NAME_1] owes money');
    expect(doubtedClaims('{"problems":[{"n":1,"why":"see http://x"},{"n":9}]}', [claim!], { '[NAME_1]': 'Jordan Sample' })).toEqual(['Jordan Sample owes money']);
  });
});

describe('source sentences', () => {
  const masked = 'DEAR [NAME_1],\nPay $184.50 by March 5, 2027. Service ends April 1, 2027.';
  const raw = JSON.stringify({
    what_it_says: { text: 'You owe money, [NAME_1].', from: [2] },
    what_you_must_do: [{ text: 'Pay $184.50 by March 5, 2027.', from: ['S2'] }],
    deadline: { text: 'March 5, 2027', from: [3, 99] },
    amounts: ['$184.50'],
    agency_contact: null,
  });
  const { summary, sources } = restoreReply(parseReply(raw, masked), { '[NAME_1]': 'Jordan Sample' });
  const letter = masked.replace('[NAME_1]', 'Jordan Sample');

  it('turns sentence numbers into the letter\'s own words', () => {
    expect(summary.what_it_says).toBe('You owe money, Jordan Sample.');
    expect(sources!['Pay $184.50 by March 5, 2027.']).toEqual(['Pay $184.50 by March 5, 2027.']);
    expect(userPrompt(masked, '').data).toContain('3| Service ends April 1, 2027.');
  });
  it('flags a line whose source does not hold its figures, or accepts a line that names none', () => {
    expect(proofOf(letter, 'Pay $184.50 by March 5, 2027.', sources).backed).toBe(true);
    const wrong = proofOf(letter, 'March 5, 2027', sources);
    expect(wrong.backed).toBe(false);
    expect(wrong.ranges.length).toBeGreaterThan(0);
    expect(proofOf(letter, '$184.50', sources).backed).toBe(true);
  });
  it('plants a mistake that keeps the old source, so a swap shows up', () => {
    const s: Summary = { ...summary, what_you_must_do: ['Pay by March 5, 2027.', 'Service ends April 1, 2027.'] };
    const src = { 'Pay by March 5, 2027.': ['Pay $184.50 by March 5, 2027.'], 'Service ends April 1, 2027.': ['Service ends April 1, 2027.'] };
    const planted = plant(s, 'dates_swapped', src)!;
    expect(codeFlags(letter, planted.summary, planted.sources)).toContain('The source sentence does not match: Pay by April 1, 2027.');
  });
});
