# Notice Translator: plain English for government letters, with a check you can see

## Overview

Notice Translator is a small web app. You upload a public government notice as a PDF or a photo, and it tells you what the notice says, what you must do, the deadline, the amounts and how to reach the agency. It then shows the summary next to the original text, with a reading grade for both and a check that every date and dollar amount made it into the summary.

It is built with AWS Amplify Gen 2 and custom CDK: Amazon S3, API Gateway with AWS WAF, AWS Step Functions, AWS Lambda, Amazon DynamoDB, Amazon Bedrock Guardrails and Amazon Nova 2 Lite. It is a demo, for English notices only, and it is not legal or benefits advice.

## The problem and why it matters

Notices about water bills, benefit renewals, parking tickets and inspections carry real consequences. They are also often written in long, formal sentences. "Failure to comply will result in termination of benefits effective May 1" is a sentence that matters a great deal and is easy to skim past.

A language model can rewrite such a letter in seconds. The risk is that a clean, friendly summary quietly leaves something out. For this kind of document, a missing date can cost someone money or a service. So the project rests on one rule: do not take the model's word for it.

Code pulls every date, amount and time limit from the original text, converts each to one format, and looks for it in the summary. "$1,234.50" and "1234.5" count as the same amount. "March 5, 2027" and "03/05/2027" count as the same date. Anything missing is retried once, and what is still missing is flagged in red. Reading grade is also calculated in code, with the Flesch-Kincaid formula.

Personal details are masked before the model sees the text. A guardrail finds names, phone numbers and similar data, the app swaps them for placeholders, and it puts them back afterwards.

## The "aha" moment

I tested the deployed app with a fictional benefit renewal letter. The summary read well, and it left out the date the benefits would stop. The check flagged it. I tightened the prompt, and it was still left out. I then sent the whole missed sentence back to the model on retry, and it was still left out.

That changed my design. When something is missing, the app now copies the sentence straight from the letter into the warning. The reader sees it whether or not the model cooperates. The lesson: when a fact must reach the user, deliver it with code, and let the model do the rewriting.

## What the evaluation showed

I ran 24 short fictional notices through the real guardrails and model. The input was text, so OCR was not part of this test.

| Measure | Result |
|---|---|
| Average reading grade, original | 9.0 |
| Average reading grade, summary | 4.2 |
| Summaries at grade 8 or below | 24 of 24 |
| Summaries with no missing items | 24 of 24 |
| Reading-grade retry | ran twice, fixed both |
| Missing-item retry | ran once, fixed it |
| Dates extracted from the originals | 22 of 22 |
| Amounts extracted from the originals | 23 of 24 |
| Deadlines extracted correctly | 24 of 24 |

Three cautions. These notices are short and simpler than the sample letters, so the perfect completeness score should not be read as "it never misses": the benefit letter above shows that it does. The deadline score is not independent, because this set exposed two patterns that I then added. The one missed amount was written in words, "fifty dollars", which the check does not detect. That is a real blind spot, since the app cannot flag what it cannot find.

## A tip that helped

Check what your account can use before you design around it. My AWS project on the Free plan refused Amazon Textract, Amazon Comprehend and Claude on Bedrock. A few read-only calls and one tiny test request showed this. I used the Amplify skill from the Agent Toolkit for AWS while building, and switched to tesseract.js and pdfjs inside Lambda, Bedrock Guardrails for masking, and Amazon Nova 2 Lite.

## What I learned and would do differently

I would test model access on the first day, before writing a plan. I would also build the evaluation set with longer, messier letters and real phone photos of printed fictional notices. Free OCR has only been tested here on clean images, and the check cannot catch a figure that OCR misreads. Scanned PDFs without a text layer are not supported.

## What it costs to run

A later safeguard asks the model, in the same call, whether the document is a government or agency notice at all. In the same run it rejected all 8 test documents that were not, such as a recipe and a shop receipt, and accepted all 24 notices. The prompt names several of those document types, so expect a lower score on unseen ones.

The run used 16,455 input tokens and 3,581 output tokens over 32 documents. At list prices, the Bedrock cost, including guardrail checks, was about **$0.0007 per document**. This is calculated from usage, not taken from a bill, and it leaves out Lambda time and the other services. The larger cost is fixed: AWS WAF is about $6 a month, whether or not anyone visits.
