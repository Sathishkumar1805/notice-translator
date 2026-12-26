# What the checks catch

One mistake at a time was planted in real model summaries of 30 fictional notices, on Amazon Bedrock. Text input; photo reading is not tested here.

| Planted mistake | Old code checks | New code checks | Second AI reading | New code and AI together |
|---|---|---|---|---|
| wrong amount | 24/24 | 24/24 | 24/24 | 24/24 |
| wrong date | 25/25 | 25/25 | 25/25 | 25/25 |
| date left out | 24/25 | 24/25 | 16/25 | 25/25 |
| two dates swapped | 0/9 | 7/9 | 9/9 | 9/9 |
| two amounts swapped | 0/9 | 3/9 | 9/9 | 9/9 |
| action reversed | 0/28 | 0/28 | 28/28 | 28/28 |
| "by" changed to "after" | 0/12 | 11/12 | 12/12 | 12/12 |
| wrong phone number | 0/6 | 6/6 | 0/6 | 6/6 |
| invented claim | 0/29 | 0/29 | 29/29 | 29/29 |
| **Total** | 73/167 | 100/167 | 152/167 | 167/167 |

## False alarms on the unchanged summaries

| Old code checks | New code checks | Second AI reading | New code and AI together |
|---|---|---|---|
| 2/30 | 3/30 | 6/30 | 9/30 |

A flag on an unchanged summary may be a real mistake by the model or a false alarm:

- letter 4: The deadline to act is: 2027-07-19
- letter 8: The deadline to act is: Aug. 31, 2027
- letter 15: The deadline to act is: May 3, 2027
- letter 17: The deadline to act is: September 21, 2027
- letter 18: June, Juniper Utilities will replace meters on March 9
- letter 18: Error
- letter 21: You have 20 days from the date you received this notice to respond
- letter 22: added 50.00
- letter 26: Your letter does not give January 20, 2027 as the deadline.
- letter 27: missing 2027-05-01

Failed letters: 1. Model tokens: 88453 in, 19659 out, about $0.08 at list prices, without guardrail charges.

The new code rules were written knowing these kinds of mistake, so real-world results will likely be lower.
