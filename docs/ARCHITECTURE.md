# Notice Translator: architecture, development and deployment

Notice Translator turns a public government notice (PDF or photo) into plain English, then checks the summary against the letter. It is a demo: English notices only, and not legal advice.

- Live site: https://notice-translator.amplify.app
- AWS Region: `us-east-2`
- Stack: React and Vite, Amplify Gen 3 (website), Amplify Gen 2 with AWS CDK (backend), Step Functions, Lambda (Node.js 22, arm64), Amazon Bedrock

## 1. Architecture

### High level

![High-level architecture](architecture-high.png)

1. The browser loads the static site from AWS Amplify.
2. It asks the API to create a job and receives a pre-signed upload form.
3. It uploads the file straight to S3.
4. It asks the API to start the job, which starts a Step Functions execution.
5. It polls the API until the job succeeds or fails.

### Low level

![Low-level design](architecture-low.png)

### Pipeline

Defined in [notice.asl.json](../amplify/statemachine/notice.asl.json). Each step is one Lambda in [amplify/functions/](../amplify/functions/). Steps pass only the job ID and small flags. Notice text stays in DynamoDB.

| State | Function | What it does |
|---|---|---|
| Validate | `validate.ts` | Checks size (10 MB), real file type and PDF page count (10) |
| ExtractText | `ocr.ts`, `extract-text.ts` | PDF text layer with pdfjs; photos with tesseract.js. Turns sideways photos and resizes them to 4 million pixels |
| MaskPII | `mask.ts` | Rejects non-English or very long text, then masks personal data with a Bedrock Guardrail |
| Summarize | `summarize.ts` | Asks Nova 2 Lite for a structured summary of the masked text, restores the masked values, runs code checks |
| Evaluate | `evaluate.ts` | Keeps the better draft. Retries at most once for missing facts and once for a reading grade above 8. Then runs a second AI reading |
| RecordFailure | `fail.ts` | Stores an error code. Keeps an earlier good summary if there is one |

Throttling and service errors are retried 3 times with backoff. Invalid model output is retried once. The whole execution times out after 900 seconds.

### API

| Route | Function | Purpose |
|---|---|---|
| `POST /jobs` | `api.ts` | Create a job; return a pre-signed S3 POST valid for 5 minutes |
| `POST /jobs/{id}/start` | `api.ts` | Start the pipeline. A job cannot run twice |
| `GET /jobs/{id}` | `api.ts` | Status, current stage and result. Returns 410 after expiry |
| `POST /jobs/{id}/try` | `try.ts` | "Try to fool the checks": plant a mistake in a copy and re-check it. At most 12 per job |

Limits: 10 requests per second (burst 20), 10,000 per day, and 300 requests per IP per 5 minutes (AWS WAF).

### Data

| Store | Contents | Lifetime |
|---|---|---|
| S3, `uploads/{jobId}` | The uploaded file. Private, encrypted, TLS only | 1 day |
| DynamoDB, key `jobId` | Status, stage, original and masked text, placeholders, photo word positions, summary | 24 hours (TTL) |

### How a summary is checked

- Code checks that dates, amounts, deadlines and contacts match the letter.
- The model names the source sentence for each line, and code verifies it. "Show in letter" highlights that sentence in the text or on the photo.
- For "within N days", code works out the date and shows the working.
- A second AI reading lists claims it could not match.

These checks can miss mistakes and can raise false alarms. The page always keeps the letter in view. Measured results are in [eval/checks.md](../eval/checks.md).

### Security

- Personal data is masked before any model call. Masking can miss some.
- The model treats notice text as untrusted data, and a guardrail filters prompt attacks.
- The browser never calls a model.
- Each Lambda has only the IAM actions it needs.
- CORS allows the website origin only.
- Logs hold job IDs, timings, counts and error names. They never hold notice text.
- The Content Security Policy is added to the page at build time ([vite.config.ts](../vite.config.ts)). That form cannot stop other sites from framing the page.

### Source code by service

| Service | Deployed | Source code |
|---|---|---|
| Lambda: ApiHandler | Job routes | [api.ts](../amplify/functions/api.ts) |
| Lambda: Try | "Try to fool the checks" | [try.ts](../amplify/functions/try.ts), [reading.ts](../amplify/functions/reading.ts) |
| Lambda: Validate | File checks | [validate.ts](../amplify/functions/validate.ts) |
| Lambda: Ocr | Text from PDF or photo | [ocr.ts](../amplify/functions/ocr.ts), [extract-text.ts](../amplify/functions/extract-text.ts) |
| Lambda: Mask | Hide personal data | [mask.ts](../amplify/functions/mask.ts) |
| Lambda: Summarize | Write the summary | [summarize.ts](../amplify/functions/summarize.ts) |
| Lambda: Evaluate | Retry decision, second reading | [evaluate.ts](../amplify/functions/evaluate.ts), [reading.ts](../amplify/functions/reading.ts) |
| Lambda: Fail | Record errors | [fail.ts](../amplify/functions/fail.ts) |
| Lambda: 3 helpers | S3 auto-delete, Amplify branch linker | None in this repository; generated by CDK and Amplify |
| API Gateway | REST API, stage `prod` | [notice.ts](../amplify/custom/notice.ts) |
| AWS WAF | Web ACL on the API | [notice.ts](../amplify/custom/notice.ts) |
| Step Functions | Pipeline state machine | [notice.asl.json](../amplify/statemachine/notice.asl.json), wired in [notice.ts](../amplify/custom/notice.ts) |
| S3 | Uploads bucket | [notice.ts](../amplify/custom/notice.ts) |
| DynamoDB | Jobs table | [notice.ts](../amplify/custom/notice.ts) |
| Bedrock | 2 guardrails, Nova 2 Lite | Setup in [notice.ts](../amplify/custom/notice.ts), calls in [bedrock.ts](../shared/bedrock.ts) |
| CloudWatch Logs | Log groups | [notice.ts](../amplify/custom/notice.ts) |
| CloudWatch, SNS, Budgets | 2 alarms, 1 topic, 1 budget | [ops.ts](../amplify/custom/ops.ts) |
| IAM | Roles and policies | [notice.ts](../amplify/custom/notice.ts) |
| Amplify Gen 3 | Website | [src/](../src/), [public/](../public/), [index.html](../index.html), [amplify.jsonc](../amplify.jsonc), [vite.config.ts](../vite.config.ts) |

[shared/](../shared/) has no service of its own: it is bundled into the Lambdas and the website. [backend.ts](../amplify/backend.ts) is the backend entry point.

## 2. Repository layout

| Path | Contents |
|---|---|
| [src/](../src/) | React app |
| [shared/](../shared/) | Logic used by the Lambdas, the mock backend, tests and the browser: checks, dates, masking, schemas |
| [amplify/backend.ts](../amplify/backend.ts) | Backend entry point and environment settings |
| [amplify/custom/](../amplify/custom/) | CDK constructs: `notice.ts` (service), `ops.ts` (alarms and budget) |
| [amplify/functions/](../amplify/functions/) | Lambda handlers |
| [dev/mockApi.ts](../dev/mockApi.ts) | Local stand-in for the backend |
| [tests/](../tests/), [e2e/](../e2e/) | Vitest and Playwright tests |
| [eval/](../eval/) | Evaluation data, scripts and results |
| [scripts/](../scripts/) | Sample generation, CDK synth, smoke test |
| [public/samples/](../public/samples/) | Fictional sample notices |

## 3. Development setup

You need Node 22 or later. An AWS account is needed only for the sandbox and for deployment.

```bash
npm ci
npm run dev          # http://localhost:5173
```

### Mock mode (default, free)

With no backend configured, the app calls a mock API inside the Vite dev server. It handles the sample notices only. It really reads the sample photos, but no model or AWS service is called.

### Sandbox mode (real AWS, costs money)

```bash
AWS_REGION=us-east-2 npx ampx sandbox --once
npm run dev
```

This writes `amplify_outputs.json`, which the app reads to find the API. The sandbox includes a WAF web ACL that is billed while it exists. Remove it when you finish:

```bash
AWS_REGION=us-east-2 npx ampx sandbox delete
```

Then delete `amplify_outputs.json` to return to mock mode.

The app picks its API address in this order ([config.ts](../src/config.ts)): `VITE_API_URL`, then `amplify_outputs.json`, then the mock API in development.

### Commands

| Command | What it does |
|---|---|
| `npm test` | Unit, Lambda, state machine and component tests |
| `npm run typecheck` | TypeScript check |
| `npm run build` | Type check and production build into `dist/` |
| `npx playwright install chromium && npm run e2e` | Browser tests against the mock backend |
| `npm run synth` | Build the CDK templates locally; creates nothing |
| `npm run eval` | Mock evaluation; rewrites `eval/results.md` |
| `npm run samples` | Regenerate the sample notices |

## 4. Deployment

The website and the backend are deployed separately, from your own machine. A push to GitHub updates neither. Every step below creates resources or costs money.

### Settings

| Variable | Used by | Meaning |
|---|---|---|
| `APP_ORIGIN` | Backend | Website address. The backend accepts requests from this address only. Required for a branch deployment |
| `BUDGET_EMAIL` | Backend | Receives alarm and budget email. **Leaving it out on a later deployment removes the budget and the email subscription** |
| `BEDROCK_MODEL_ID` | Backend | Optional. Default `us.amazon.nova-2-lite-v1:0` |
| `VITE_API_URL` | Website | The API address, set on the website app |

### First deployment

1. Check that the model answers:
   ```bash
   aws bedrock-runtime converse --region us-east-2 --model-id us.amazon.nova-2-lite-v1:0 \
     --messages '[{"role":"user","content":[{"text":"Say hi"}]}]'
   ```
2. Create an Amplify app with no repository and a `main` branch. It only names the backend.
3. Deploy the backend (see below).
4. Create the website app: `aws amplifygen3 create --name notice-translator`
5. Point the site at the backend, using `apiUrl` from `amplify_outputs.json`:
   `aws amplifygen3 var set VITE_API_URL <apiUrl> -e production`
6. Publish the site: `aws amplifygen3 deploy -e production`
7. Confirm the alarm subscription email.

### Update the backend

```bash
CI=1 AWS_REGION=us-east-2 APP_ORIGIN=https://<app-name>.amplify.app BUDGET_EMAIL=<email> \
  npx ampx pipeline-deploy --branch main --app-id <backend-app-id> --outputs-out-dir /tmp/notice-outputs
```

`--outputs-out-dir` keeps `amplify_outputs.json` out of the repository. If that file is left in the project root, local development calls the production backend and is refused.

### Update the website

```bash
aws amplifygen3 deploy -e production
```

### Verify

Open the live site and run a sample notice. For a photo change, use **Parking ticket (photo)**.

The repository also holds `amplify.yml` and `customHttp.yml`, for hosting that builds from a connected repository. The steps above do not use them.

## 5. Operations

- **Logs:** one CloudWatch log group per function, kept 7 days.
- **Alarms:** `LambdaErrors` (all functions summed) and `PipelineFailures`, sent by email through SNS.
- **Budget:** 20 USD a month, with email at 50, 80 and 100 percent. It alerts; it does not stop spending.
- **Cost:** about $0.0014 of Bedrock use per notice at list prices (see [eval/results.md](../eval/results.md)). Each WAF web ACL adds about $6 a month.

### Troubleshooting

| Symptom | Likely cause |
|---|---|
| Local app is refused by the API | A production `amplify_outputs.json` is in the project root. Delete it |
| Browser shows a CORS error | `APP_ORIGIN` does not match the website address |
| Slow or failed summaries under load | Bedrock throttling. Check `InvocationThrottles` in CloudWatch |
| Operations suddenly return "Access Denied" | A project spend limit may have been reached. Check AWS Settings > Billing |
| A job fails with an error message | The codes and messages are in [errors.ts](../shared/errors.ts) |

## 6. Known limitations

- English only. Up to 10 pages and 10 MB; PDF, JPEG or PNG.
- Scanned PDFs with no text layer are not supported. Upload a photo of the page.
- Blurry or badly lit photos may be misread, and the checks compare against what was read.

The full list is in the [README](../README.md#known-limitations).
