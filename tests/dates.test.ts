import { describe, expect, it } from 'vitest';
import { codeFlags } from '../shared/checks';
import { workedDates } from '../shared/dates';
import { findAmounts } from '../shared/extract';
import { parseReply } from '../shared/summarize';

const dates = (text: string) => workedDates(text).map((w) => [w.date, w.assumed]);

describe('date math', () => {
  it('counts from the date on the letter when the letter does not say where to start', () => {
    expect(dates('Citation dated 6 June 2027. Pay within 14 days, after which it increases.')).toEqual([['2027-06-20', true]]);
  });
  it('counts from a stated start', () => {
    expect(dates('Date of issuance: January 20, 2027\nAppeal within 30 days of the date of this notification.')).toEqual([['2027-02-19', false]]);
    expect(dates('Reply within 2 weeks of March 1, 2027.')).toEqual([['2027-03-15', false]]);
    expect(dates('Notice date: January 31, 2027\nPay within 1 month of this notice.')).toEqual([['2027-02-28', false]]);
  });
  it('does not guess', () => {
    const top = 'Notice date: February 1, 2027\n';
    expect(dates(`${top}Return it within 10 days of receipt.`)).toEqual([]);
    expect(dates(`${top}You have 10 days to reply from when you receive this.`)).toEqual([]);
    expect(dates(`${top}Pay within 10 business days.`)).toEqual([]);
    expect(dates(`${top}Appeal within 10 days of the hearing.`)).toEqual([]);
    expect(dates('A hearing is on May 3, 2027. Pay within 10 days.')).toEqual([]);
  });
  const letter = 'Citation dated 6 June 2027. The penalty of $40.00 must be received within 14 days.';
  const summary = (deadline: string) => ({ what_it_says: 'A $40.00 ticket dated June 6, 2027.', what_you_must_do: [], deadline, amounts: ['$40.00'], agency_contact: null });
  it('accepts the right counted date and flags a wrong one', () => {
    expect(codeFlags(letter, summary('June 20, 2027, within 14 days'))).toEqual([]);
    expect(codeFlags(letter, summary('June 21, 2027, within 14 days'))).toContain('Not in your letter: June 21, 2027');
    expect(codeFlags(letter, summary('after June 20, 2027, within 14 days'))).toContain('The summary says "after June 20, 2027". Your letter does not say "after".');
  });
});

describe('false alarm fixes', () => {
  it('reads amounts written in words', () => {
    expect(findAmounts('Charges of fifty dollars, or one hundred and twenty-five dollars, or two thousand dollars.').map((a) => a.value)).toEqual(['50.00', '125.00', '2000.00']);
  });
  it('adds the sentence that "that date" points back to', () => {
    const text = 'Your renewal is due on February 28, 2027. The fee is $75.00; after that date it is $112.50.';
    const reply = JSON.stringify({ what_it_says: { text: '$112.50 if not paid by February 28, 2027', from: [2] }, what_you_must_do: [], deadline: null, amounts: [], agency_contact: null });
    expect(parseReply(reply, text).sources?.['$112.50 if not paid by February 28, 2027']).toHaveLength(2);
  });
});

describe('a starting date is not a deadline', () => {
  it('does not flag the date a count starts from', () => {
    const letter = 'Date of issuance: January 20, 2027\nAppeal within 30 days of this notice. Pay by April 15, 2027.';
    const summary = { what_it_says: 'A tax notice.', what_you_must_do: ['Pay by April 15, 2027.'], deadline: 'within 30 days of January 20, 2027', amounts: [], agency_contact: null };
    expect(codeFlags(letter, summary)).toEqual([]);
  });
});
