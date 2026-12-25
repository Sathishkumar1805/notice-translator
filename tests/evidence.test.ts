import { describe, expect, it } from 'vitest';
import { deadlineCalendar } from '../shared/calendar';
import { findInvented, locate } from '../shared/evidence';
import type { Summary } from '../shared/schema';

const letter = 'March 1, 2027\n\nPay $1,234.50 by April 2, 2027. Benefits end May 1, 2027.\nCall 555-010-0119. You have thirty days to appeal.';
const summary = (over: Partial<Summary>): Summary => ({
  what_it_says: 'A notice.', what_you_must_do: [], deadline: null, amounts: [], agency_contact: null, ...over,
});

describe('facts the letter does not have', () => {
  it('accepts the same facts written another way', () => {
    const s = summary({ what_it_says: 'Pay $1234.50 by 04/02/2027.', what_you_must_do: ['Act before May 1.'] });
    expect(findInvented(letter, s)).toEqual([]);
  });
  it('flags an added date, amount and time limit', () => {
    const s = summary({ what_it_says: 'Pay $99 by June 9, 2027.', what_you_must_do: ['Reply within 10 days.'] });
    expect(findInvented(letter, s).map((i) => i.raw)).toEqual(['June 9, 2027', '$99', 'within 10 days']);
  });
});

describe('proof in the letter', () => {
  const quoted = (line: string) => locate(letter, line).map(([a, b]) => letter.slice(a, b));
  it('finds the sentence with the same date', () => {
    expect(quoted('Your benefits stop on May 1, 2027.')).toEqual(['Benefits end May 1, 2027.']);
  });
  it('leaves headings out of the sentence', () => {
    const text = 'COUNTY OFFICE (FICTIONAL)\nMarch 1, 2027\nDear Riley Placeholder,\nYour benefit of $316.00 is\nunder review.';
    expect(locate(text, '$316.00').map(([x, y]) => text.slice(x, y))).toEqual(['Your benefit of $316.00 is\nunder review.']);
  });
  it('finds a phone number', () => {
    expect(quoted('555-010-0119')).toEqual(['Call 555-010-0119.']);
  });
  it('gives no link to a line without a figure or contact', () => {
    expect(quoted('Read the letter.')).toEqual([]);
  });
});

describe('calendar file', () => {
  it('is an all-day entry with a reminder', () => {
    const file = deadlineCalendar('2027-12-31', 'Check, then act; see letter', 'u1', new Date('2027-01-01T00:00:00Z'));
    expect(file).toContain('DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101');
    expect(file).toContain('DESCRIPTION:Check\\, then act\\; see letter');
    expect(file).toContain('TRIGGER:-P3D');
  });
});
