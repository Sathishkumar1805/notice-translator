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

The reader sees the sentence whether or not the model cooperates, and the app now puts it inside the summary, under "Also in your letter". When a fact must reach the user, deliver it with code, and let the model do the rewriting.

I have changed the model's instructions several times since. Sometimes it keeps May 1 and sometimes it drops it again. In my latest live tests it dropped it, and the check caught it each time.

## The model points, code quotes

A check the reader cannot see is hard to trust. So code numbers every sentence of the letter, and the model must say which numbers each line of its summary came from.

- **Show in letter** highlights those sentences. The words come from the letter, not from the model.
- If a line's dates or amounts are not in the sentences it named, the app says so.
- Anything the summary left out is added in the letter's own words.
- A dated deadline can be added to a calendar.
- A letter often says "within 30 days" and never prints the date. Code counts it, shows the working and adds it to a calendar. On my sample tax notice that is February 19, 2027, the last day to appeal. It does not guess when the count starts on the day you receive the letter, or runs in business days.

My first version failed. The model wrote the numbers in a way that broke its own output, skipped half of them, and 7 of 30 letters did not finish. Adding one worked example to the instructions and accepting small format slips fixed it: in later runs it gave a source for every line.

## Try to fool it

Under a summary there is a box called **Try to fool the checks**. Pick a mistake, such as swapping two dates or reversing an action. The app plants it in a copy of your summary, runs the same checks and shows what caught it, or that nothing did.

## How it works

The website is hosted with the new AWS Amplify (Gen 3). Behind it, an Amplify Gen 2 backend with custom CDK runs the steps:

1. Read the file inside AWS Lambda, with tesseract.js for photos and pdfjs for PDFs.
2. Stop if the text is not English.
3. Mask names, phone numbers and similar data with Amazon Bedrock Guardrails, before the model sees anything.
4. Ask Amazon Nova 2 Lite whether this is a government or agency notice and, if it is, to summarize it and name its source sentences.
5. Check the dates, amounts, sources and reading grade in code, and retry once for a missing item or a high grade.
6. Ask the model once more whether the letter supports each statement in the finished summary.

AWS Step Functions connects the steps. Uploads are deleted after a day, results expire after 24 hours, and the logs never contain notice text.

## Testing my own checks

I planted one mistake at a time in real model summaries of 30 fictional notices and counted what got flagged. I also gave the same mistakes to Amazon Bedrock's own contextual grounding check, at a threshold of 0.7.

| Planted mistake | Figure checks only | All my code checks | Second AI reading | Code and AI reading | AWS grounding |
|---|---|---|---|---|---|
| Wrong amount or date | 49/49 | 49/49 | 49/49 | 49/49 | 48/49 |
| Date left out | 25/25 | 25/25 | 11/25 | 25/25 | 3/25 |
| Two dates or amounts swapped | 0/18 | 13/18 | 18/18 | 18/18 | 15/18 |
| Action reversed | 0/28 | 0/28 | 28/28 | 28/28 | 24/28 |
| "by" changed to "after" | 0/16 | 16/16 | 16/16 | 16/16 | 16/16 |
| Wrong phone number | 0/6 | 6/6 | 0/6 | 6/6 | 0/6 |
| Invented claim | 0/30 | 0/30 | 29/30 | 29/30 | 30/30 |
| **Total** | **74/172** | **109/172** | **151/172** | **171/172** | **136/172** |
| Clean summaries warned | 1/30 | 1/30 | 0/30 | 1/30 | 1/30 |

What this says, including the parts that do not flatter me:

- Code and AI cover each other. Code alone misses reversed actions and invented claims. The AI reading alone misses wrong phone numbers and more than half of the dropped dates.
- AWS grounding caught every invented claim, where my checks missed one. It is not built to notice what was left out, and it missed all the wrong phone numbers here.
- An earlier version warned on 9 of 30 clean summaries. I read each warning. Most came from my own code: it could not read "fifty dollars", it lost the sentence that "that date" pointed back to, and it asked the second reading whether an expiry date was a "deadline to act". Fixing these brought it to 1, and that one is a real omission.
- That 1 in 30 is optimistic. I fixed the false alarms on the same letters I measured, one second reading did not run, and new letters will likely raise more warnings.
- The planted mistakes are blunt, and I wrote the code rules knowing what I would plant. Real mistakes can be subtler.

## What the evaluation showed

I ran 24 short fictional notices and 8 other documents, such as a recipe and a shop receipt, through the real guardrails and model. The input was text, so photo reading was not part of this test.

| Measure | Result |
|---|---|
| Average reading grade, original | 9.0 |
| Average reading grade, summary | 4.5 |
| Summaries at grade 8 or below | 23 of 24 |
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

Amazon Bedrock costs about **$0.0014 per document**, including guardrail checks: $0.0009 to mask and summarize, measured in the evaluation, and about $0.0005 for the second reading, estimated from live token counts. Each "try to fool it" click costs about the same as a second reading and is limited to 12 per notice. This is calculated from token usage at list prices, not taken from a bill, and it leaves out Lambda and the other services. The larger cost is fixed: the AWS WAF protection on the backend is about $6 a month, whether or not anyone visits. The website is on Amplify's free plan.
