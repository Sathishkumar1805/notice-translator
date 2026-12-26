# Evaluation results

Real Bedrock and Guardrails calls on text input. OCR is not exercised.

Notices: 24. Completed: 24.

## Extraction from the original text (real code)

| Measure | Recall | Precision |
|---|---|---|
| Dates | 100.0% (22/22) | 100.0% (22/22) |
| Amounts | 95.8% (23/24) | 100.0% (23/23) |

Deadline correct: 100.0% (24/24)

## Summaries

| Measure | Value |
|---|---|
| Average grade, original | 9.0 |
| Average grade, summary | 4.5 |
| At grade 8 or below | 95.8% (23/24) |
| No missing items | 100.0% (24/24) |
| Missing-item retry ran / fixed | 0 / 0 |
| Reading-grade retry ran / fixed | 1 / 0 |

## Documents that are not notices

Rejected: 100.0% (8/8). Wrongly summarized: none.

## Cost per notice

Input tokens 23681, output tokens 4478, PII units 32, filter units (estimated from length) 33.
Bedrock cost per document: $0.00088. Lambda time for OCR is not included.
Prices used are list prices, not a bill.

The model prompt names several of the non-notice types tested (recipe, résumé, receipt, advertisement, story, manual), so the rejection score is likely higher than on unseen documents.

Two deadline patterns (number words, "the 1st of April") were added after this set exposed them, so the deadline score is not independent of the set.

## Misses

- n22 amounts: expected [50.00] got []
