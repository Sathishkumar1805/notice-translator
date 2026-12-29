# Notice Translator

Upload a public government notice (PDF or photo) and get it in plain English, with a check that every date and dollar amount survived the rewrite. Built for the AWS "Amplify Your Ideas" hackathon.

> This is a plain-language summary, not legal or benefits advice. Check the original letter and the official agency website before acting.

**Live demo:** https://notice-translator.amplify.app (try a sample notice). The website is hosted with AWS Amplify Gen 3; the backend is Amplify Gen 2 with custom CDK. Both are deployed from a local machine, so a push to GitHub does not update them.

**Demo video:** https://youtu.be/iGiWfZEJcEQ

## What it does

1. Checks the file and reads its text inside Lambda: tesseract.js for photos, pdfjs for PDFs with a text layer.
2. Stops if the notice is not English.
3. Masks personal data with a Bedrock Guardrail before any model call.
4. Asks Amazon Nova 2 Lite on Bedrock for a structured plain-language summary. The same call says whether the document is a government or agency notice; if not, the app stops. The screen shows which step is running.
5. Checks in code that every date, amount and deadline is in the summary, and measures the Flesch-Kincaid reading grade. It retries at most once for missing facts and once for a reading grade above 8.
6. Shows its proof: a summary line with a date, amount or contact links to the matching sentence in the letter, any date, amount or contact not found in the letter is flagged, the model names the letter sentences each line came from and code checks them, some mix-ups and a second AI reading's doubts are listed, you can plant a mistake and watch the checks, and a dated deadline can be added to a calendar. When a letter says only "within N days", code works out the date and shows the working.

## Architecture

Details, diagrams, development setup and deployment: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

```mermaid
flowchart LR
  U[Browser] -->|static site| H[Amplify Gen 3]
  U -->|API| W[WAF] --> G[API Gateway] --> A[API Lambda]
  U -->|pre-signed POST| S[(S3, 1 day)]
  A --> D[(DynamoDB, 24 h TTL)]
  A --> F[Step Functions]
  F --> V[Validate] --> O[Read text: tesseract.js / pdfjs]
  F --> M[Mask: Guardrail] --> B[Summarize: Nova on Bedrock] --> E[Evaluate]
  E -->|up to two retries| B
  E --> D
  E -->|second reading| B2[Nova on Bedrock]
  G -->|try to fool the checks| T[Try Lambda] --> B2
  T --> D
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
3. Deploy the production backend with your own credentials. `APP_ORIGIN` is the website's address; the backend accepts requests from that address only.
   `CI=1 AWS_REGION=us-east-2 APP_ORIGIN=https://<app-name>.amplify.app BUDGET_EMAIL=<email> npx ampx pipeline-deploy --branch main --app-id <backend-app-id>`
   `<backend-app-id>` is an Amplify app with no repository and a `main` branch; it only names the backend.
4. Create the website app (`amplify.jsonc` holds its build settings): `aws amplifygen3 create --name notice-translator`
5. Tell the site where the backend is (the `apiUrl` in `amplify_outputs.json`): `aws amplifygen3 var set VITE_API_URL <apiUrl> -e production`
6. Publish: `aws amplifygen3 deploy -e production`
7. Confirm the alarm subscription email.

`ampx` writes `amplify_outputs.json`. Delete it afterwards, or local development will call the production backend and be refused.

Gen 3 cannot set response headers for a static site, so the Content Security Policy is added to the page at build time (`vite.config.ts`). That form cannot stop other sites from framing the page.

Optional: `BEDROCK_MODEL_ID` changes the model, for example to a Claude profile if the account is given access.

## Cost per notice

Bedrock costs about $0.0014 per document at list prices: $0.0009 to mask and summarize, measured over 24 notices and 8 non-notices (see [eval/results.md](eval/results.md)), and about $0.0005 for the second reading, estimated from live token counts. Each "try to fool the checks" click is one more reading, limited to 12 per notice. Lambda and other services are not included. Each backend's WAF web ACL adds about $6 a month.

## Security and privacy

Logs hold job IDs, timings, counts and error names only. Uploads are deleted after 1 day and results expire after 24 hours. Notice text is treated as untrusted data in the prompt. The browser never calls a model.

## Known limitations

- Demo only. English notices only.
- Up to 10 pages and 10 MB; JPEG, PNG or PDF.
- Scanned PDFs with no text layer are not supported. Upload a photo of the page instead.
- Photo reading uses free OCR: blurry or badly lit photos may be misread. It was tuned on 12 simulated photos, not real ones. A figure misread the same way twice gets no warning.
- The check compares against the text that OCR read. If OCR misreads a figure, the check cannot know.
- Amounts written in words are read only when followed by "dollars".
- Dates counted from "within N days" skip business days and counts that start on receipt. When the letter does not say where a count starts, the date on the letter is used and the page says so.
- Masking relies on the guardrail and may miss some personal data.
- The checks can miss mistakes and can raise false alarms. In a test on 30 summaries they caught 171 of 172 planted mistakes and warned on 1 unchanged summary. The false alarms were fixed using those same 30 letters, so expect more on new ones (see [eval/checks.md](eval/checks.md)). The planted mistakes were blunt.
- Flesch-Kincaid is a rough estimate of reading difficulty.

## License

MIT
