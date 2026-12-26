# What the checks catch

One mistake at a time was planted in real model summaries of 30 fictional notices, on Amazon Bedrock. Text input; photo reading is not tested here.

| Planted mistake | Figure checks | Source sentence check | All code checks | Second AI reading | All code and reading | AWS grounding 0.5 | AWS grounding 0.7 |
|---|---|---|---|---|---|---|---|
| Change a dollar amount | 24/24 | 24/24 | 24/24 | 24/24 | 24/24 | 23/24 | 23/24 |
| Change a date | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 | 25/25 |
| Leave out a date | 25/25 | 0/25 | 25/25 | 11/25 | 25/25 | 1/25 | 3/25 |
| Swap two dates | 0/9 | 7/9 | 8/9 | 9/9 | 9/9 | 6/9 | 8/9 |
| Swap two amounts | 0/9 | 5/9 | 5/9 | 9/9 | 9/9 | 7/9 | 7/9 |
| Reverse an action | 0/28 | 0/28 | 0/28 | 28/28 | 28/28 | 23/28 | 24/28 |
| Change "by" to "after" | 0/16 | 0/16 | 16/16 | 16/16 | 16/16 | 14/16 | 16/16 |
| Change a phone number | 0/6 | 6/6 | 6/6 | 0/6 | 6/6 | 0/6 | 0/6 |
| Add a claim the letter never made | 0/30 | 0/30 | 0/30 | 29/30 | 29/30 | 30/30 | 30/30 |
| **Total** | 74/172 | 67/172 | 109/172 | 151/172 | 171/172 | 129/172 | 136/172 |

## Warnings on the unchanged summaries

| | Figure checks | Source sentence check | All code checks | Second AI reading | All code and reading | AWS grounding 0.5 | AWS grounding 0.7 |
|---|---|---|---|---|---|---|---|
| Summaries warned | 1/30 | 0/30 | 1/30 | 0/30 | 1/30 | 1/30 | 1/30 |

The model gave a source sentence for 128 of 128 summary lines.

AWS grounding is Amazon Bedrock Guardrails contextual grounding, one call per claim, flagged when the score is under the threshold. It was tried only in this comparison; the app does not use it.

A warning on an unchanged summary may be a real mistake by the model or a false alarm:

- second reading did not run: Error
- letter 27: Left out: May 1, 2027

Letters that did not finish: 0. Cost about $0.13 at list prices, without content-filter guardrail charges.

The mistakes are blunt, and the code rules were written knowing what kinds would be planted, so real-world results will likely be lower.
