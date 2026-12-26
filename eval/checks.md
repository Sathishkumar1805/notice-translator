# What the checks catch

One mistake at a time was planted in real model summaries of 30 fictional notices, on Amazon Bedrock. Text input; photo reading is not tested here.

| Planted mistake | Figure checks | Source sentence check | All code checks | Second AI reading | All code and reading | AWS grounding 0.5 | AWS grounding 0.7 |
|---|---|---|---|---|---|---|---|
| Change a dollar amount | 24/24 | 24/24 | 24/24 | 24/24 | 24/24 | 23/24 | 23/24 |
| Change a date | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 |
| Leave out a date | 24/25 | 1/25 | 24/25 | 11/25 | 25/25 | 2/25 | 3/25 |
| Swap two dates | 0/10 | 8/10 | 9/10 | 10/10 | 10/10 | 7/10 | 9/10 |
| Swap two amounts | 0/9 | 7/9 | 7/9 | 9/9 | 9/9 | 8/9 | 8/9 |
| Reverse an action | 0/28 | 3/28 | 3/28 | 28/28 | 28/28 | 21/28 | 22/28 |
| Change "by" to "after" | 0/16 | 3/16 | 16/16 | 15/16 | 16/16 | 14/16 | 16/16 |
| Change a phone number | 0/6 | 6/6 | 6/6 | 0/6 | 6/6 | 0/6 | 0/6 |
| Add a claim the letter never made | 0/30 | 1/30 | 1/30 | 29/30 | 29/30 | 30/30 | 30/30 |
| **Total** | 73/173 | 78/173 | 115/173 | 151/173 | 172/173 | 130/173 | 136/173 |

## Warnings on the unchanged summaries

| | Figure checks | Source sentence check | All code checks | Second AI reading | All code and reading | AWS grounding 0.5 | AWS grounding 0.7 |
|---|---|---|---|---|---|---|---|
| Summaries warned | 3/30 | 5/30 | 6/30 | 5/30 | 9/30 | 2/30 | 2/30 |

The model gave a source sentence for 129 of 129 summary lines.

AWS grounding is Amazon Bedrock Guardrails contextual grounding, one call per claim, flagged when the score is under the threshold. It was tried only in this comparison; the app does not use it.

A warning on an unchanged summary may be a real mistake by the model or a false alarm:

- letter 6: Not in your letter: June 20, 2027
- letter 6: The source sentence does not match: June 20, 2027
- letter 6: The source sentence does not match: $80.00 civil penalty if not paid by June 20, 2027
- letter 6: Second reading: The deadline to act is: June 20, 2027
- letter 8: Second reading: The deadline to act is: Aug. 31, 2027
- letter 15: Second reading: The deadline to act is: May 3, 2027
- second reading did not run: Error
- letter 19: The source sentence does not match: $112.50 late fee if not paid by February 28, 2027
- letter 20: Second reading: The deadline to act is: October 8, 2027
- letter 22: Not in your letter: $50
- letter 22: The source sentence does not match: Annual collection charges of $50 are payable by June 30, 2027.
- letter 22: The source sentence does not match: Pay the annual collection charge of $50 by June 30, 2027.
- letter 22: The source sentence does not match: $50 annual collection charge
- letter 26: The source sentence does not match: If you disagree, send a written appeal within 30 days of January 20, 2027.
- letter 26: Second reading: The deadline to act is: April 15, 2027
- letter 27: Left out: May 1, 2027
- letter 28: The source sentence does not match: Pay the $35.00 penalty within 14 days.

Letters that did not finish: 0. Cost about $0.13 at list prices, without content-filter guardrail charges.

The mistakes are blunt, and the code rules were written knowing what kinds would be planted, so real-world results will likely be lower.
