# Demo script (under 3 minutes)

The story: an AI summary once dropped an important date, so the app proves every fact against the letter.

## Before recording

1. Open https://notice-translator.amplify.app and run **Benefit renewal (PDF)** once. The model's answer can differ between runs.
2. Run it in a fresh tab for the recording, with the browser zoomed so the text is easy to read.
3. Have the sample PDF open in another tab: https://notice-translator.amplify.app/samples/fictional-benefits-renewal.pdf
4. In one more tab, run **Property tax assessment (PDF)** and scroll to the box **Date worked out from "within 30 days"**. Running it ahead avoids waiting on camera.

## Script

| Time | Shot | Say |
|---|---|---|
| 0:00 | The sample PDF, zoomed on the last sentence of the second paragraph | "This made-up letter says benefits will end on May 1st. It is one sentence, near the bottom of a formal paragraph." |
| 0:15 | Stay on the letter | "While building this, I asked an AI to put it in plain English. The answer read well, and that date was gone." |
| 0:30 | App home page; choose **Benefit renewal (PDF)**; press **Try a sample notice** | "So Notice Translator does not take the model's word for it." |
| 0:45 | Progress bar and steps | "It reads the file, hides names and phone numbers before any model sees them, then writes and checks the summary." |
| 1:00 | **What it says**; press **Show in letter** on the first line | "Plain English. And for every date and amount, one press shows the sentence it came from." |
| 1:20 | Press **Show in letter** on another line; hold on the highlight | "The model has to say which sentence each line came from. Code checks it, and the words you see are the letter's own." |
| 1:35 | **Dates and amounts check** | "Code checks dates, amounts and contacts against the letter. A second AI reading looks for changed meaning. Both can miss things, so the letter stays on screen." |
| 1:55 | Tax sample tab: the box under **Deadline**; press **Add February 19, 2027 to your calendar** | "This tax letter says appeal within 30 days, and never prints the last day. Code counts it: February 19th. It shows the working, and puts it in your calendar." |
| 2:12 | Back to the benefit tab. **Try to fool the checks**: choose **Reverse an action**; press **Plant it** | "Do not trust my checks either. Plant a mistake. Here it says do NOT send your proof. Caught." |
| 2:32 | README architecture diagram | "It runs on the new AWS Amplify, with Step Functions, Bedrock Guardrails and Amazon Nova." |
| 2:43 | The disclaimer | "English-only demo, not legal advice. When a fact must reach someone, deliver it with code." |

## If a red warning appears

If the summary leaves out May 1, 2027, keep the take. Hold on the red box and say: "And here it is again. The model left the date out, and code copied the sentence from the letter." Do not fake a warning.

## Notes

- The reading grade and recipe rejection shots were dropped to stay under 3 minutes.
- Practise the planted mistake once before recording; the model's answer can differ between runs.
- Use only fictional files.
