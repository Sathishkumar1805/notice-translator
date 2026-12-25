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
| Average grade, summary | 4.1 |
| At grade 8 or below | 100.0% (24/24) |
| No missing items | 100.0% (24/24) |
| Missing-item retry ran / fixed | 0 / 0 |
| Reading-grade retry ran / fixed | 1 / 1 |

## Cost per notice

Input tokens 10086, output tokens 2463, PII units 24, filter units (estimated from length) 25.
Bedrock cost per notice: $0.00068. Lambda time for OCR is not included.
Prices used are list prices, not a bill.

Two deadline patterns (number words, "the 1st of April") were added after this set exposed them, so the deadline score is not independent of the set.

## Misses

- n22 amounts: expected [50.00] got []
