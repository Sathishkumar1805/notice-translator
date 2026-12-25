import { describe, expect, it } from 'vitest';
import { findDeadlines } from '../shared/extract';
import { disagreements, joinSplitAmounts } from '../shared/reading';

describe('photo reading', () => {
  it('joins an amount split by a space', () => {
    expect(joinSplitAmounts('benefit of $31 6.00 per month')).toBe('benefit of $316.00 per month');
    expect(joinSplitAmounts('Pay $5 and 3.50 later')).toBe('Pay $5 and 3.50 later');
  });
  it('lists figures two readings disagree on', () => {
    expect(disagreements('Pay $316.00 by May 1, 2027.', 'Pay $31.00 by May 1, 2027.')).toEqual(['$316.00', '$31.00']);
    expect(disagreements('Pay $5.', 'Pay $5.')).toEqual([]);
  });
  it('finds a deadline phrase broken across lines', () => {
    expect(findDeadlines('received no\nlater than March 5, 2027').map((d) => d.value)).toEqual(['2027-03-05']);
  });
});
