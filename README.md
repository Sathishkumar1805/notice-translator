# Notice Translator

Upload a public government notice (PDF or photo) and get it in plain English, with a check that every date and dollar amount survived the rewrite. Built for the AWS "Amplify Your Ideas" hackathon with Amplify Gen 2.

> This is a plain-language summary, not legal or benefits advice. Check the original letter and the official agency website before acting.

**Status:** built and tested locally. The backend runs in a development sandbox. The live site is not deployed yet.

## What it does

1. Checks the file and reads its text inside Lambda: tesseract.js for photos, pdfjs for PDFs with a text layer.
2. Stops if the notice is not English.
3. Masks personal data with a Bedrock Guardrail before any model call.
4. Asks Amazon Nova 2 Lite on Bedrock for a structured plain-language summary.
5. Checks in code that every date, amount and deadline is in the summary, and measures the Flesch-Kincaid reading grade. It retries once for each problem.

## Architecture

```mermaid
flowchart LR
  U[Browser] -->|static site| H[Amplify Hosting]
  U -->|API| W[WAF] --> G[API Gateway] --> A[API Lambda]
  U -->|pre-signed POST| S[(S3, 1 day)]
  A --> D[(DynamoDB, 24 h TTL)]
  A --> F[Step Functions]
  F --> V[Validate] --> O[Read text: tesseract.js / pdfjs]
  F --> M[Mask: Guardrail] --> B[Summarize: Nova on Bedrock] --> E[Evaluate]
  E -->|one retry| B
  E --> D
  F -.-> C[CloudWatch alarms]
```

## Local setup

Node 22 or later.

```bash
npm ci
npm run dev        # http://localhost:5173, mock backend: sample notices only
npm test           # unit, Lambda and component tests
npx playwright install chromium && npm run e2e
npm run synth      # build the CDK templates locally; creates nothing in AWS
npm run eval       # mock evaluation, writes eval/results.md
```

## Deployment

Region: `us-east-2`. It works on the AWS Free plan. Every step here creates resources or costs money.

1. Test the model (a fraction of a cent):
   `aws bedrock-runtime converse --region us-east-2 --model-id us.amazon.nova-2-lite-v1:0 --messages '[{"role":"user","content":[{"text":"Say hi"}]}]'`
2. Sandbox for development. It includes a WAF web ACL, billed while it exists:
   `AWS_REGION=us-east-2 npx ampx sandbox --once`, then `npm run dev`.
3. Push to GitHub after `gitleaks dir .` and `gitleaks git .` pass.
4. In the Amplify console (us-east-2), connect the repository and branch, with a service role that has `AmplifyBackendDeployFullAccess`.
5. Set the branch environment variables `APP_ORIGIN` (the app's `https://<branch>.<app-id>.amplifyapp.com` address) and `BUDGET_EMAIL`. Then redeploy.
6. Confirm the alarm subscription email.

Optional: `BEDROCK_MODEL_ID` changes the model, for example to a Claude profile if the account is given access.

## Cost per notice

About $0.006 for a one-page notice, plus about $6 a month for WAF. This is an estimate; it has not been measured yet.

## Security and privacy

Logs hold job IDs, timings, counts and error names only. Uploads are deleted after 1 day and results expire after 24 hours. Notice text is treated as untrusted data in the prompt. The browser never calls a model.

## Known limitations

- Demo only. English notices only.
- Up to 10 pages and 10 MB; JPEG, PNG or PDF.
- Scanned PDFs with no text layer are not supported. Upload a photo of the page instead.
- Photo reading uses free OCR: blurry, tilted or shadowed photos may be misread. It has only been tested on clean images.
- The check compares against the text that OCR read. If OCR misreads a figure, the check cannot know.
- Amounts written in words ("fifty dollars") are not detected.
- Masking relies on the guardrail and may miss some personal data.
- Flesch-Kincaid is a rough estimate of reading difficulty.

## License

MIT
