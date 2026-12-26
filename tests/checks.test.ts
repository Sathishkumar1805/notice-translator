import { describe, expect, it } from 'vitest';
import { findInvented } from '../shared/evidence';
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
