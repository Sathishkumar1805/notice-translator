// Plants one mistake at a time in real model summaries and counts what the checks catch. Calls Bedrock and costs money.
import { readFileSync, writeFileSync } from 'node:fs';
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { converse, findPiiWithGuardrail, verifyClaims } from '../shared/bedrock';
import { findInvented } from '../shared/evidence';
import { findAmounts, findDates, findMissing, summaryText } from '../shared/extract';
import { maskText } from '../shared/mask';
import { runPipeline, type Services } from '../shared/pipeline';
import { findMixups } from '../shared/roles';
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
const modelId = process.env.BEDROCK_MODEL_ID ?? 'us.amazon.nova-2-lite-v1:0';
const tokens = { input: 0, output: 0 };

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

// Edits apply to every text field, so the summary stays consistent with its own mistake.
const edit = (s: Summary, f: (t: string) => string): Summary => ({
  what_it_says: f(s.what_it_says),
  what_you_must_do: s.what_you_must_do.map(f),
  deadline: s.deadline === null ? null : f(s.deadline),
  amounts: s.amounts.map(f),
  agency_contact: s.agency_contact === null ? null : f(s.agency_contact),
});
const replace = (s: Summary, from: string, to: string) => edit(s, (t) => t.split(from).join(to));
const swap = (s: Summary, a: string, b: string) => edit(s, (t) => t.split(a).join('\u0000').split(b).join(a).split('\u0000').join(b));
const distinct = (found: { value: string; raw: string }[]) => [...new Map(found.map((f) => [f.value, f.raw])).values()];
const changed = (s: Summary, next: Summary) => (JSON.stringify(s) === JSON.stringify(next) ? null : next);

const MISTAKES: Record<string, (s: Summary) => Summary | null> = {
  'wrong amount': (s) => { const [a] = distinct(findAmounts(summaryText(s))); return a ? changed(s, replace(s, a, '$9,999')) : null; },
  'wrong date': (s) => { const [d] = distinct(findDates(summaryText(s))); return d ? changed(s, replace(s, d, 'December 30, 2031')) : null; },
  'date left out': (s) => { const d = distinct(findDates(summaryText(s))).at(-1); return d ? changed(s, replace(s, d, 'that day')) : null; },
  'two dates swapped': (s) => { const [a, b] = distinct(findDates(summaryText(s))); return a && b ? changed(s, swap(s, a, b)) : null; },
  'two amounts swapped': (s) => { const [a, b] = distinct(findAmounts(summaryText(s))); return a && b ? changed(s, swap(s, a, b)) : null; },
  'action reversed': (s) => {
    const [first, ...rest] = s.what_you_must_do;
    return first ? { ...s, what_you_must_do: [`Do not ${first[0]!.toLowerCase()}${first.slice(1)}`, ...rest] } : null;
  },
  '"by" changed to "after"': (s) => changed(s, edit(s, (t) => t.replace(/\b(by|before)\b(?=\s+[A-Z0-9])/g, 'after'))),
  'wrong phone number': (s) => changed(s, edit(s, (t) => t.replace(/555-\d{3}-\d{4}/g, '555-999-9999'))),
  'invented claim': (s) => ({ ...s, what_it_says: `${s.what_it_says} You will be arrested if you ignore this.` }),
};

async function check(letter: string, masked: string, placeholders: Record<string, string>, s: Summary) {
  const missing = findMissing(letter, s).missing.map((i) => `missing ${i.value}`);
  const invented = findInvented(letter, s);
  const before = [...missing, ...invented.filter((i) => i.kind !== 'contact').map((i) => `added ${i.value}`)];
  const code = [...missing, ...invented.map((i) => `added ${i.value}`), ...findMixups(letter, s)];
  const claims = claimsOf(s).map((c) => remask(c, placeholders));
  const out = await patient(() => verifyClaims(client, modelId, filter, masked, claims));
  tokens.input += out.inputTokens;
  tokens.output += out.outputTokens;
  return { before, code, claims: claimsOf(s), doubts: doubtedClaims(out.raw, claims, placeholders) };
}

const tally: Record<string, { n: number; before: number; code: number; meaning: number; all: number }> = {};
const clean = { n: 0, before: 0, code: 0, meaning: 0, all: 0 };
const notes: string[] = [];
let errors = 0;
let next = 0;

async function worker() {
  while (next < letters.length) {
    const index = next++;
    const letter = letters[index]!;
    console.error(`letter ${index + 1}/${letters.length}`);
    try {
      const { result } = await runPipeline(letter, services);
      const { masked, placeholders } = maskText(letter, await services.findPii(letter));
      const base = await check(letter, masked, placeholders, result.summary);
      clean.n++;
      if (base.before.length) clean.before++;
      if (base.code.length) clean.code++;
      if (base.doubts.length) clean.meaning++;
      if (base.code.length || base.doubts.length) clean.all++;
      for (const m of [...base.code, ...base.doubts]) notes.push(`letter ${index + 1}: ${m}`);
      for (const [name, plant] of Object.entries(MISTAKES)) {
        const mutant = plant(result.summary);
        if (!mutant) continue;
        const got = await check(letter, masked, placeholders, mutant);
        // Only a flag the unchanged summary did not have counts, and a doubt must be about a changed statement.
        const before = got.before.some((f) => !base.before.includes(f));
        const code = got.code.some((f) => !base.code.includes(f));
        const meaning = got.doubts.some((d) => !base.claims.includes(d));
        const t = (tally[name] ??= { n: 0, before: 0, code: 0, meaning: 0, all: 0 });
        t.n++;
        t.before += +before;
        t.code += +code;
        t.meaning += +meaning;
        t.all += +(code || meaning);
      }
    } catch (error) {
      errors++;
      notes.push(`letter ${index + 1}: ${(error as Error).name}`);
    }
  }
}

(async () => {
  await worker();
  const rows = Object.keys(MISTAKES).filter((k) => tally[k]).map((k) => [k, tally[k]!] as const);
  const sum = rows.reduce((a, [, t]) => ({ n: a.n + t.n, before: a.before + t.before, code: a.code + t.code, meaning: a.meaning + t.meaning, all: a.all + t.all }), { n: 0, before: 0, code: 0, meaning: 0, all: 0 });
  const row = (name: string, t: typeof sum) => `| ${name} | ${t.before}/${t.n} | ${t.code}/${t.n} | ${t.meaning}/${t.n} | ${t.all}/${t.n} |`;
  const cost = (tokens.input * 0.33 + tokens.output * 2.75) / 1e6;
  writeFileSync('eval/checks.md', `# What the checks catch

One mistake at a time was planted in real model summaries of ${clean.n} fictional notices, on Amazon Bedrock. Text input; photo reading is not tested here.

| Planted mistake | Old code checks | New code checks | Second AI reading | New code and AI together |
|---|---|---|---|---|
${rows.map(([k, t]) => row(k, t)).join('\n')}
${row('**Total**', sum)}

## False alarms on the unchanged summaries

| Old code checks | New code checks | Second AI reading | New code and AI together |
|---|---|---|---|
| ${clean.before}/${clean.n} | ${clean.code}/${clean.n} | ${clean.meaning}/${clean.n} | ${clean.all}/${clean.n} |

A flag on an unchanged summary may be a real mistake by the model or a false alarm:

${notes.map((n) => `- ${n}`).join('\n') || 'None.'}

Failed letters: ${errors}. Model tokens: ${tokens.input} in, ${tokens.output} out, about $${cost.toFixed(2)} at list prices, without guardrail charges.

The new code rules were written knowing these kinds of mistake, so real-world results will likely be lower.
`);
  console.log(readFileSync('eval/checks.md', 'utf8'));
})();
