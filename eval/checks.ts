// Plants one mistake at a time in real model summaries and counts what each kind of check catches.
// Calls Amazon Bedrock and costs money. See eval/checks.md for the last results.
import { readFileSync, writeFileSync } from 'node:fs';
import { ApplyGuardrailCommand, BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { converse, findPiiWithGuardrail, verifyClaims } from '../shared/bedrock';
import { codeFlags } from '../shared/checks';
import { workedDates } from '../shared/dates';
import { findInvented } from '../shared/evidence';
import { findMissing } from '../shared/extract';
import { maskText } from '../shared/mask';
import { MISTAKES, plant, type Mistake } from '../shared/mistakes';
import { runPipeline, type Services } from '../shared/pipeline';
import { isBacked, linesOf, type Sources } from '../shared/proof';
import type { Summary } from '../shared/schema';
import { claimsOf, doubtedClaims, remask } from '../shared/verify';

const need = (name: string) => {
  const value = process.env[name];
  if (!value) throw new Error(`Set ${name}`);
  return value;
};
const client = new BedrockRuntimeClient({ region: process.env.AWS_REGION ?? 'us-east-2', maxAttempts: 8, retryMode: 'adaptive' });

async function patient<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      if ((error as Error).name !== 'ThrottlingException' || attempt === 10) throw error;
      await new Promise((done) => setTimeout(done, 15_000 * attempt));
    }
  }
}
const pii = { id: need('PII_GUARDRAIL_ID'), version: need('PII_GUARDRAIL_VERSION') };
const filter = { id: need('GUARDRAIL_ID'), version: need('GUARDRAIL_VERSION') };
const grounding = need('GROUNDING_GUARDRAIL_ID');
const modelId = process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0';
const tokens = { input: 0, output: 0 };
let groundingUnits = 0;

const services: Services = {
  findPii: async (text) => (await patient(() => findPiiWithGuardrail(client, pii, text))).matches,
  async callModel(masked, extra, missed) {
    const out = await patient(() => converse(client, modelId, filter, masked, extra, missed));
    tokens.input += out.inputTokens;
    tokens.output += out.outputTokens;
    return out.raw;
  },
};

const letters: string[] = [
  ...(JSON.parse(readFileSync('eval/labeled.json', 'utf8')) as { text: string }[]).map((c) => c.text),
  ...(JSON.parse(readFileSync('public/samples/index.json', 'utf8')) as { file: string; text: string }[])
    .filter((s) => !s.file.includes('spanish'))
    .map((s) => s.text),
];

/** Amazon Bedrock Guardrails contextual grounding: a score from 0 to 1 for one claim against the letter. */
async function score(letter: string, claim: string): Promise<number> {
  const out = await patient(() => client.send(new ApplyGuardrailCommand({
    guardrailIdentifier: grounding,
    guardrailVersion: 'DRAFT',
    source: 'OUTPUT',
    outputScope: 'FULL',
    content: [
      { text: { text: letter, qualifiers: ['grounding_source'] } },
      { text: { text: 'What does this letter say?', qualifiers: ['query'] } },
      { text: { text: claim, qualifiers: ['guard_content'] } },
    ],
  })));
  groundingUnits += out.usage?.contextualGroundingPolicyUnits ?? 0;
  const value = out.assessments?.[0]?.contextualGroundingPolicy?.filters?.[0]?.score;
  if (value === undefined) throw new Error('no grounding score');
  return value;
}

const METHODS = ['figures', 'sources', 'code', 'reading', 'both', 'aws50', 'aws70'] as const;
type Tally = Record<(typeof METHODS)[number], number> & { n: number };
const empty = (): Tally => ({ n: 0, figures: 0, sources: 0, code: 0, reading: 0, both: 0, aws50: 0, aws70: 0 });

const tally: Partial<Record<Mistake, Tally>> = {};
const clean = empty();
const notes: string[] = [];
let errors = 0;
let linesWithSource = 0;
let lineCount = 0;

async function read(masked: string, placeholders: Record<string, string>, summary: Summary) {
  const claims = claimsOf(summary).map((c) => remask(c, placeholders));
  try {
    const out = await patient(() => verifyClaims(client, modelId, filter, masked, claims));
    tokens.input += out.inputTokens;
    tokens.output += out.outputTokens;
    return doubtedClaims(out.raw, claims, placeholders);
  } catch (error) {
    notes.push(`second reading did not run: ${(error as Error).name}`);
    return [];
  }
}

const figures = (letter: string, s: Summary) => [
  ...findMissing(letter, s).missing.map((i) => `missing ${i.value}`),
  ...findInvented(letter, s).filter((i) => i.kind !== 'contact').map((i) => `added ${i.value}`),
];
const unbacked = (letter: string, s: Summary, sources?: Sources) => { const worked = workedDates(letter); return (sources ? linesOf(s).filter((l) => !isBacked(l, sources[l], worked)) : []); };

async function check(letter: string, index: number) {
  const { result } = await runPipeline(letter, services);
  const { summary, sources } = result;
  const { masked, placeholders } = maskText(letter, await services.findPii(letter));
  const lines = linesOf(summary);

  const base = {
    figures: figures(letter, summary),
    sources: unbacked(letter, summary, sources),
    code: codeFlags(letter, summary, sources),
    reading: await read(masked, placeholders, summary),
    claims: claimsOf(summary),
  };
  const scores = new Map<string, number>();
  for (const claim of base.claims) scores.set(claim, await score(letter, claim));
  const lowest = Math.min(...scores.values());

  lineCount += lines.length;
  linesWithSource += lines.filter((l) => sources?.[l]).length;
  clean.n++;
  clean.figures += +!!base.figures.length;
  clean.sources += +!!base.sources.length;
  clean.code += +!!base.code.length;
  clean.reading += +!!base.reading.length;
  clean.both += +!!(base.code.length || base.reading.length);
  clean.aws50 += +(lowest < 0.5);
  clean.aws70 += +(lowest < 0.7);
  for (const m of [...base.code, ...base.reading.map((d) => `Second reading: ${d}`)]) notes.push(`letter ${index + 1}: ${m}`);

  // Only a warning the unchanged summary did not have counts as catching the mistake.
  const fresh = (now: string[], before: string[]) => now.some((f) => !before.includes(f));
  for (const name of Object.keys(MISTAKES) as Mistake[]) {
    const planted = plant(summary, name, sources);
    if (!planted) continue;
    const reading = fresh(await read(masked, placeholders, planted.summary), base.claims);
    let low = 1;
    for (const claim of claimsOf(planted.summary).filter((c) => !scores.has(c))) low = Math.min(low, await score(letter, claim));
    const code = fresh(codeFlags(letter, planted.summary, planted.sources), base.code);

    const t = (tally[name] ??= empty());
    t.n++;
    t.figures += +fresh(figures(letter, planted.summary), base.figures);
    t.sources += +fresh(unbacked(letter, planted.summary, planted.sources), base.sources);
    t.code += +code;
    t.reading += +reading;
    t.both += +(code || reading);
    t.aws50 += +(low < 0.5);
    t.aws70 += +(low < 0.7);
  }
}

async function main() {
  for (const [index, letter] of letters.entries()) {
    console.error(`letter ${index + 1}/${letters.length}`);
    try {
      await check(letter, index);
    } catch (error) {
      errors++;
      notes.push(`letter ${index + 1} did not finish: ${(error as Error).name}: ${(error as Error).message.slice(0, 80)}`);
    }
  }
  const rows = (Object.keys(MISTAKES) as Mistake[]).filter((k) => tally[k]).map((k) => [MISTAKES[k], tally[k]!] as const);
  const sum = rows.reduce((total, [, t]) => {
    total.n += t.n;
    for (const m of METHODS) total[m] += t[m];
    return total;
  }, empty());
  const columns = 'Figure checks | Source sentence check | All code checks | Second AI reading | All code and reading | AWS grounding 0.5 | AWS grounding 0.7 |';
  const rule = '|---|---|---|---|---|---|---|---|';
  const row = (name: string, t: Tally) => `| ${name} | ${METHODS.map((m) => `${t[m]}/${t.n}`).join(' | ')} |`;
  const cost = (tokens.input * 0.33 + tokens.output * 2.75) / 1e6 + (groundingUnits * 0.1) / 1000;
  writeFileSync('eval/checks.md', `# What the checks catch

One mistake at a time was planted in real model summaries of ${clean.n} fictional notices, on Amazon Bedrock. Text input; photo reading is not tested here.

| Planted mistake | ${columns}
${rule}
${rows.map(([name, t]) => row(name, t)).join('\n')}
${row('**Total**', sum)}

## Warnings on the unchanged summaries

| | ${columns}
${rule}
${row('Summaries warned', clean)}

The model gave a source sentence for ${linesWithSource} of ${lineCount} summary lines.

AWS grounding is Amazon Bedrock Guardrails contextual grounding, one call per claim, flagged when the score is under the threshold. It was tried only in this comparison; the app does not use it.

A warning on an unchanged summary may be a real mistake by the model or a false alarm:

${notes.map((n) => `- ${n}`).join('\n') || 'None.'}

Letters that did not finish: ${errors}. Cost about $${cost.toFixed(2)} at list prices, without content-filter guardrail charges.

The mistakes are blunt, and the code rules were written knowing what kinds would be planted, so real-world results will likely be lower.
`);
  console.log(readFileSync('eval/checks.md', 'utf8'));
}

void main();
