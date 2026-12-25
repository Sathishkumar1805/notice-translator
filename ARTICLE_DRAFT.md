# The AI dropped the date my benefits would end. So I stopped trusting it.

## A letter, a summary and a missing date

One of my test letters is a made-up benefit renewal notice. It says that the reader must prove their income and address by April 2, 2027, and then: "Failure to comply will result in termination of benefits effective May 1, 2027."

I asked an AI model to rewrite the letter in plain English. The summary was clear and friendly. It did not mention May 1.

That is the worst kind of mistake, because nothing looks wrong. A reader would not go back to the original to find a date they did not know was there.

## What I built

Notice Translator takes a public government notice as a PDF or a photo. It tells you what the notice says, what you must do, the deadline, the amounts and how to reach the agency. It shows that summary next to the original text, with a reading grade for both and a check of every date and dollar amount.

You can try it with a fictional sample: https://notice-translator.amplify.app

It is a demo. It reads English only, and it is not legal or benefits advice.

## Why it matters

Notices about water bills, benefit renewals, parking tickets and inspections carry real consequences, and they are often written in long, formal sentences. Plain language helps only if it is also complete. A summary that reads well and leaves out a date can cost someone money or a service.

## The "aha" moment

My first idea was to fix the model. I tightened the prompt, and it still left the date out. I then sent the whole missed sentence back to the model and asked again. In my test it left the date out again.

So I stopped trying to make the model promise, and let code do the part that has to be right. Code pulls every date, amount and time limit from the original text, converts each to one format and looks for it in the summary. "March 5, 2027" and "03/05/2027" count as the same date. When something is missing, the app says so in red and copies the sentence straight from the letter into the warning.

The reader sees the sentence whether or not the model cooperates. When a fact must reach the user, deliver it with code, and let the model do the rewriting.

I later changed the model's instructions again, and in my latest two runs it kept May 1. I keep the check anyway, because I cannot know when a model will drop a date next.

## Showing the proof

A check the reader cannot see is hard to trust, so the app now shows its work:

- A summary line with a date, amount or contact has a **Show in letter** button that highlights the matching sentence.
- The check also runs in reverse: a date, amount or time limit in the summary that is not in the letter is flagged.
- A dated deadline can be added to a calendar, with a reminder three days before.

## How it works

The website is hosted with the new AWS Amplify (Gen 3). Behind it, an Amplify Gen 2 backend with custom CDK runs the steps:

1. Read the file inside AWS Lambda, with tesseract.js for photos and pdfjs for PDFs.
2. Stop if the text is not English.
3. Mask names, phone numbers and similar data with Amazon Bedrock Guardrails, before the model sees anything.
4. Ask Amazon Nova 2 Lite whether this is a government or agency notice and, if it is, to summarize it.
5. Check the dates, amounts and reading grade in code, and retry once for each problem.

AWS Step Functions connects the steps. Uploads are deleted after a day, results expire after 24 hours, and the logs never contain notice text.

## What the evaluation showed

I ran 24 short fictional notices and 8 other documents, such as a recipe and a shop receipt, through the real guardrails and model. The input was text, so photo reading was not part of this test.

| Measure | Result |
|---|---|
| Average reading grade, original | 9.0 |
| Average reading grade, summary | 4.2 |
| Summaries at grade 8 or below | 24 of 24 |
| Summaries with no missing items | 24 of 24 |
| Dates extracted from the originals | 22 of 22 |
| Amounts extracted from the originals | 23 of 24 |
| Deadlines extracted correctly | 24 of 24 |
| Other documents rejected | 8 of 8 |

Read these with care. The 24 notices are shorter and simpler than the sample letters, so "no missing items" does not mean it never misses: the benefit letter shows that it does. I added two deadline patterns after this set exposed them. The prompt names several of the rejected document types. The one missed amount was written in words, "fifty dollars", and the app cannot flag what it cannot find.

## A tip that helped

Check what your account can use before you design around it. My AWS project on the Free plan refused Amazon Textract, Amazon Comprehend and Claude on Bedrock. A few read-only calls and one tiny test request showed this.

I used the Amplify skill from the Agent Toolkit for AWS while building. It helped me tell Gen 2 and Gen 3 apart and deploy the website with Gen 3.

## What I learned and would do differently

I would test model access and do a first deployment on day one. My Git-connected builds failed with a role error I never solved, and I ended up deploying from my laptop.

I would also start with real phone photos of printed letters. Then I made 12 computer-generated "phone photos" with shadows, dim light and sideways pages. In dim light the text reader turned $316.00 into $31.00, and nothing warned me. The app now reads each photo two ways and says so when they disagree on a figure. After the fixes it read 48 of 48 figures, but I tuned it on those same images, and real photos will be harder. A figure read wrongly both times would still pass. Scanned PDFs without a text layer are not supported.

## What it costs to run

In the evaluation, Amazon Bedrock cost about **$0.0007 per document**, including guardrail checks. This is calculated from token usage at list prices, not taken from a bill, and it leaves out Lambda and the other services. The larger cost is fixed: the AWS WAF protection on the backend is about $6 a month, whether or not anyone visits. The website is on Amplify's free plan.
