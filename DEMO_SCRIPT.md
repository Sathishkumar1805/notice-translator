# Demo script (under 3 minutes)

The story: an AI summary once dropped an important date, so the app proves every fact against the letter.

## Before recording

1. Open https://notice-translator.amplify.app and run **Benefit renewal (PDF)** once. The model's answer can differ between runs.
2. Run it in a fresh tab for the recording, with the browser zoomed so the text is easy to read.
3. Have the sample PDF open in another tab: https://notice-translator.amplify.app/samples/fictional-benefits-renewal.pdf
4. In one more tab, run **Property tax assessment (PDF)** and scroll to the box **Date worked out from "within 30 days"**. Running it ahead avoids waiting on camera.
5. In another tab, run **Parking ticket (photo)** the same way.
6. Open [docs/architecture-high.png](docs/architecture-high.png) full screen in a last tab.

## Script

| Time | Shot | Say |
|---|---|---|
| 0:00 | The sample PDF, zoomed on the last sentence of the second paragraph | "Made for the AWS Amplify Your Ideas competition. This made-up letter says benefits will end on May 1st, in one sentence near the bottom." |
| 0:12 | Stay on the letter | "While building this, I asked an AI to put it in plain English. The answer read well, and that date was gone." |
| 0:22 | App home page; choose **Benefit renewal (PDF)**; press **Try a sample notice** | "So Notice Translator does not take the model's word for it." |
| 0:30 | Progress bar and steps | "It reads the file, hides names and phone numbers before any model sees them, then writes and checks the summary." |
| 0:42 | **What it says**; press **Show in letter** on the first line | "Plain English. And for every date and amount, one press shows the sentence it came from." |
| 0:55 | Press **Show in letter** on another line; hold on the highlight | "The model has to say which sentence each line came from. Code checks it, and the words you see are the letter's own." |
| 1:07 | **Dates and amounts check** | "Code checks dates, amounts and contacts against the letter. A second AI reading looks for changed meaning. Both can miss things, so the letter stays on screen." |
| 1:22 | Tax sample tab: the box under **Deadline**; press **Add February 19, 2027 to your calendar** | "This tax letter says appeal within 30 days, and never prints the last day. Code counts it: February 19th. It shows the working, and puts it in your calendar." |
| 1:38 | Back to the benefit tab. **Try to fool the checks**: choose **Reverse an action**; press **Plant it** | "Do not trust my checks either. Plant a mistake. This one tells the reader NOT to do what the letter asks. Caught." |
| 1:56 | Parking photo tab: press **Show in letter** on the line about paying; hold on the marked photo | "A photo of a letter works too. The sentence is marked right on the picture." |
| 2:08 | [Architecture diagram](docs/architecture-high.png): point at AWS Amplify, then API Gateway and S3 | "It is serverless on AWS. Amplify hosts the website, and Amplify Gen 2 with CDK defines the backend. API Gateway with AWS WAF takes requests, and files go straight to S3." |
| 2:25 | Same diagram: point at the pipeline, Bedrock and DynamoDB | "Step Functions runs four steps: read, hide, summarize, check. Bedrock Guardrails mask personal data, Amazon Nova writes, and DynamoDB keeps results for one day." |
| 2:42 | The disclaimer | "English-only demo, not legal advice. When a fact must reach someone, deliver it with code." |

## If a red warning appears

If the summary leaves out May 1, 2027, keep the take. Hold on the red box and say: "And here it is again. The model left the date out, and code copied the sentence from the letter." Do not fake a warning.

## Notes

- The reading grade and recipe rejection shots were dropped to stay under 3 minutes. The script ends near 2:52, so rehearse once with a timer.
- Practise the planted mistake once before recording; the model's answer can differ between runs.
- Use only fictional files.
