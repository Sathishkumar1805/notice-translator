// Runs the pipeline on eval/labeled.json and writes eval/results.md.
// Default is MOCK mode. `npm run eval -- --real` calls Bedrock and Guardrails and costs money.
import { readFileSync, writeFileSync } from 'node:fs';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { z } from 'zod';
import { converse, findPiiWithGuardrail } from '../shared/bedrock';
import { findAmounts, findDates, findDeadlines } from '../shared/extract';
import { mockServices } from '../shared/mockServices';
import { runPipeline, type Services } from '../shared/pipeline';
import { gradeLevel } from '../shared/readability';
import { TARGET_GRADE } from '../shared/summarize';

const cases = z.array(z.object({
  id: z.string(),
  text: z.string(),
  expected_dates: z.array(z.string()),
  expected_amounts: z.array(z.string()),
  expected_deadline: z.string().nullable(),
})).parse(JSON.parse(readFileSync('eval/labeled.json', 'utf8')));

const real = process.argv.includes('--real');
// USD. Nova 2 Lite rates are from the AWS Price List API, us-east-2; guardrail rates are less certain.
const PRICE = { inputPerM: 0.33, outputPerM: 2.75, piiUnit: 0.0001, promptAttackUnit: 0.00015 };
const usage = { inputTokens: 0, outputTokens: 0, piiUnits: 0, filterUnits: 0 };

function realServices(): Services {
  const need = (name: string) => {
    const value = process.env[name];
    if (!value) throw new Error(`Set ${name} for --real`);
    return value;
  };
  const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION ?? 'us-east-2' });
  const pii = { id: need('PII_GUARDRAIL_ID'), version: need('PII_GUARDRAIL_VERSION') };
  const filter = { id: need('GUARDRAIL_ID'), version: need('GUARDRAIL_VERSION') };
  const modelId = process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0';
  return {
    async findPii(text) {
      const out = await findPiiWithGuardrail(client, pii, text);
      usage.piiUnits += out.units;
      return out.matches;
    },
    async callModel(masked, extra, missed) {
      const out = await converse(client, modelId, filter, masked, extra, missed);
      usage.inputTokens += out.inputTokens;
      usage.outputTokens += out.outputTokens;
      usage.filterUnits += Math.ceil(masked.length / 1000);
      if (out.blocked) throw new Error('blocked by guardrail');
      return out.raw;
    },
  };
}

const services = real ? realServices() : mockServices;

const tally = () => ({ hit: 0, expected: 0, got: 0 });
const dates = tally();
const amounts = tally();
let deadlineRight = 0;
const misses: string[] = [];
function compare(t: ReturnType<typeof tally>, expected: string[], got: string[], label: string) {
  const hit = expected.filter((v) => got.includes(v)).length;
  t.hit += hit;
  t.expected += expected.length;
  t.got += got.length;
  if (hit < expected.length || got.length > expected.length) misses.push(`${label}: expected [${expected}] got [${got}]`);
}

let before = 0;
let after = 0;
let done = 0;
let atTarget = 0;
let complete = 0;
const retry = { missingRan: 0, missingFixed: 0, gradeRan: 0, gradeFixed: 0 };
const errors: string[] = [];

for (const c of cases) {
  compare(dates, c.expected_dates, [...new Set(findDates(c.text).map((d) => d.value))].sort(), `${c.id} dates`);
  compare(amounts, c.expected_amounts, [...new Set(findAmounts(c.text).map((a) => a.value))], `${c.id} amounts`);
  const deadlines = findDeadlines(c.text).map((d) => d.value);
  if (c.expected_deadline ? deadlines.includes(c.expected_deadline) : deadlines.length === 0) deadlineRight++;
  else misses.push(`${c.id} deadline: expected ${c.expected_deadline} got [${deadlines}]`);
  before += gradeLevel(c.text);
  try {
    const run = await runPipeline(c.text, services);
    done++;
    after += run.result.grades.rewrite;
    if (run.result.grades.rewrite <= TARGET_GRADE) atTarget++;
    if (run.result.missing.length === 0) complete++;
    if (run.missingRetry) {
      retry.missingRan++;
      if (run.result.missing.length === 0) retry.missingFixed++;
    }
    if (run.gradeRetry) {
      retry.gradeRan++;
      if (run.result.grades.rewrite <= TARGET_GRADE) retry.gradeFixed++;
    }
  } catch (error) {
    errors.push(`${c.id}: ${(error as Error).name}`);
  }
}

// Documents that are not agency notices; each should be rejected. Only a real model can judge this.
const others = z.array(z.object({ id: z.string(), text: z.string() })).parse(JSON.parse(readFileSync('eval/non-notices.json', 'utf8')));
let rejected = 0;
const accepted: string[] = [];
if (real)
  for (const other of others) {
    try {
      await runPipeline(other.text, services);
      accepted.push(other.id);
    } catch (error) {
      if ((error as Error).name === 'NotANotice') rejected++;
      else errors.push(`${other.id}: ${(error as Error).name}`);
    }
  }

const pct = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}% (${n}/${d})` : 'n/a');
const avg = (n: number, d: number) => (d ? (n / d).toFixed(1) : 'n/a');
const cost =
  (usage.inputTokens * PRICE.inputPerM + usage.outputTokens * PRICE.outputPerM) / 1e6 +
  usage.piiUnits * PRICE.piiUnit + usage.filterUnits * PRICE.promptAttackUnit;
const mockNote = real ? '' : ' (MOCK)';

writeFileSync('eval/results.md', `# Evaluation results${real ? '' : ' — MOCK RUN'}

${real
  ? 'Real Bedrock and Guardrails calls on text input. OCR is not exercised.'
  : '**No AWS service or AI model was called.** A simple rule-based stand-in wrote the summaries. Only the extraction accuracy and the original grade level mean anything here.'}

Notices: ${cases.length}. Completed: ${done}.

## Extraction from the original text (real code)

| Measure | Recall | Precision |
|---|---|---|
| Dates | ${pct(dates.hit, dates.expected)} | ${pct(dates.hit, dates.got)} |
| Amounts | ${pct(amounts.hit, amounts.expected)} | ${pct(amounts.hit, amounts.got)} |

Deadline correct: ${pct(deadlineRight, cases.length)}

## Summaries${mockNote}

| Measure | Value |
|---|---|
| Average grade, original | ${avg(before, cases.length)} |
| Average grade, summary | ${avg(after, done)} |
| At grade ${TARGET_GRADE} or below | ${pct(atTarget, done)} |
| No missing items | ${pct(complete, done)} |
| Missing-item retry ran / fixed | ${retry.missingRan} / ${retry.missingFixed} |
| Reading-grade retry ran / fixed | ${retry.gradeRan} / ${retry.gradeFixed} |

## Documents that are not notices${mockNote}

${real ? `Rejected: ${pct(rejected, others.length)}. Wrongly summarized: ${accepted.join(', ') || 'none'}.` : 'Not tested in a mock run.'}

## Cost per notice

${real
  ? `Input tokens ${usage.inputTokens}, output tokens ${usage.outputTokens}, PII units ${usage.piiUnits}, filter units (estimated from length) ${usage.filterUnits}.
Bedrock cost per document: $${(cost / (cases.length + others.length)).toFixed(5)}. Lambda time for OCR is not included.
Prices used are list prices, not a bill.`
  : 'Not measured in a mock run.'}

The model prompt names several of the non-notice types tested (recipe, résumé, receipt, advertisement, story, manual), so the rejection score is likely higher than on unseen documents.

Two deadline patterns (number words, "the 1st of April") were added after this set exposed them, so the deadline score is not independent of the set.

## Misses

${misses.length ? misses.map((m) => `- ${m}`).join('\n') : 'None.'}
${errors.length ? `\n## Errors\n\n${errors.map((e) => `- ${e}`).join('\n')}\n` : ''}`);
console.log(readFileSync('eval/results.md', 'utf8'));
