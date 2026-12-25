# Notice Translator: Plan

Status: **path and model chosen on 2026-12-24; waiting for approval to start building.** No app code written. No AWS resources created.

## 1. Changes from the brief

| Brief | Built | Reason |
|---|---|---|
| Textract, with an asynchronous callback for PDFs | tesseract.js and pdfjs in one Lambda | Textract is denied on the Free plan, and the owner chose not to upgrade |
| Comprehend for personal data and language | Bedrock Guardrails and tinyld | Comprehend is denied on this project type |
| Claude on Bedrock | Amazon Nova 2 Lite | Claude calls are refused: "not available for this account" |
| us-east-1 | us-east-2 | The project is locked to this Region |

## 2. Model

`us.amazon.nova-2-lite-v1:0` through the Converse API, set by `BEDROCK_MODEL_ID`. It replied in the console playground on 2026-12-24. The AWS Price List API gives $0.33 input and $2.75 output per million tokens in us-east-2.

## 3. File structure

```
.
├── amplify/
│   ├── backend.ts
│   ├── custom/            notice.ts (app resources), ops.ts (alarms, budget)
│   ├── statemachine/      notice.asl.json
│   └── functions/         api, validate, ocr-sync, ocr-start, ocr-callback,
│                          mask, summarize, evaluate, fail
├── shared/                zod schemas, extraction, readability, masking, Bedrock calls, pipeline
├── src/                   React app (components, hooks, CSS modules)
├── public/samples/        fictional sample notices (PNG and PDF)
├── eval/                  labeled.json, run.ts, mocks/, results.md
├── e2e/                   Playwright test
├── amplify.yml            build settings
├── customHttp.yml         CSP and security headers
├── PLAN.md  PROGRESS.md  README.md  ARTICLE_DRAFT.md  DEMO_SCRIPT.md  LICENSE
└── .gitignore
```

## 4. Request flow

1. `POST /jobs` returns a random job ID and a pre-signed S3 POST. The POST policy limits content type (PDF, JPEG, PNG) and size (10 MB).
2. The browser uploads to S3, then calls `POST /jobs/{id}/start`.
3. The browser polls `GET /jobs/{id}`. Expired jobs are rejected even if DynamoDB has not deleted them yet.

## 5. State machine

```mermaid
stateDiagram-v2
    [*] --> Validate
    Validate --> ExtractText
    ExtractText --> MaskPII
    MaskPII --> RecordFailure: not English
    MaskPII --> Summarize
    Summarize --> Evaluate
    Evaluate --> Summarize: missing items or grade above 8, retry unused
    Evaluate --> Done: passed, or finished with warnings
    Done --> [*]
    RecordFailure --> [*]
```

- Every task has retries for transient errors and a catch that leads to `RecordFailure`.
- Error codes, each with its own user message: invalid file, too many pages, OCR failed, OCR timeout, no text found, not English, masking failed, model blocked by guardrail, model output invalid, internal error.
- State input and output carry only the job ID and flags. Notice text stays out of the execution history.
- One retry for missing items and one for reading grade, so at most three model calls per notice.

## 6. Checks on the output

- Dates, amounts and deadlines are extracted by regex from the original text and normalized.
- The model sees numbered placeholders such as `[NAME_1]` or `[PHONE_1]`. The backend restores the real values afterwards, so the agency phone number still appears in "agency_contact".
- Flesch-Kincaid grade is computed in code for both texts.
- The agency link is a fixed address (`https://www.usa.gov/agency-index`). A link written by the model is never shown.

## 7. AWS resources (all in us-east-2)

| Resource | Notes |
|---|---|
| S3 upload bucket | Public access blocked, encrypted, TLS only, objects deleted after 1 day |
| API Gateway REST API | Throttling, usage plan, CORS limited to the app domain |
| WAF web ACL | Rate-based rule per IP on the API |
| Step Functions state machine | Standard type |
| 7 Lambda functions | Node.js 22, TypeScript, one least-privilege role each |
| DynamoDB table | Key is the job ID, 24-hour TTL |
| 2 Bedrock Guardrails | One masks PII, one filters the model call |
| CloudWatch | Log groups with 7-day retention; alarms for Lambda errors and state machine failures |
| SNS alarm topic, AWS Budget | Email alerts at 50%, 80%, 100% |
| Amplify Hosting app | Connected to the GitHub branch |
| CDK bootstrap stack | Created once for the Region |

## 8. Cost estimate

Per one-page notice with Nova 2 Lite, assuming 2,500 input and 1,000 output tokens and a retry on 30% of notices:

| Item | Estimate |
|---|---|
| Model | $0.0046 |
| Guardrail checks | $0.001 |
| Lambda (including OCR), Step Functions, S3, DynamoDB, API | under $0.001 |
| **Total** | **about $0.006** |

Fixed monthly: WAF about $6 (about $7.30 from February 2027). Three months with 500 notices is about $22, within the $100 credit.

Limits that protect the budget: 10 pages per PDF (proposed, not in the brief), API throttling, WAF rate limit, and a monthly budget of $20 (proposed).

## 9. Build order

1. Scaffold, strict TypeScript, tests running.
2. Shared logic and unit tests.
3. Lambdas, each tested with sample events.
4. State machine and CDK constructs; `cdk synth` only.
5. React UI, component tests, Playwright test.
6. Evaluation with mocks, labeled as mock.
7. Secret scan with gitleaks.
8. Deployment, one approval per step.
9. Evaluation on AWS, article draft, demo script.
