// @vitest-environment node
import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { S3Client } from '@aws-sdk/client-s3';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';
import { readFileSync } from 'node:fs';
import { PDFDocument } from 'pdf-lib';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { extractItems } from '../shared/extract';
import { handler as api } from '../amplify/functions/api';
import { handler as evaluateFn } from '../amplify/functions/evaluate';
import { handler as fail } from '../amplify/functions/fail';
import { handler as mask } from '../amplify/functions/mask';
import { handler as ocr } from '../amplify/functions/ocr';
import { handler as summarize } from '../amplify/functions/summarize';
import { handler as tryFn } from '../amplify/functions/try';
import { handler as validate } from '../amplify/functions/validate';

const jobId = '3f8b1c2a-9d4e-4b7a-8c1f-2a6e5d9b0c11';
const original = 'Dear Jordan Sample,\nYou must pay $10 by March 5, 2027. Please send the form to our office.';
let job: Record<string, unknown>;
let updates: Record<string, unknown>[];
const logs: string[] = [];

const stub = (client: { prototype: { send: unknown } }, fn: (name: string, input: any) => unknown) =>
  vi.spyOn(client.prototype as any, 'send').mockImplementation(async (c: any) => fn(c.constructor.name, c.input));

beforeEach(() => {
  vi.restoreAllMocks();
  logs.length = 0;
  vi.spyOn(console, 'log').mockImplementation((line: string) => void logs.push(line));
  Object.assign(process.env, {
    TABLE_NAME: 't', BUCKET_NAME: 'b', APP_ORIGIN: 'https://app.example', MODEL_ID: 'm', AWS_REGION: 'us-east-2',
    GUARDRAIL_ID: 'g', GUARDRAIL_VERSION: '1', PII_GUARDRAIL_ID: 'p', PII_GUARDRAIL_VERSION: '1',
    STATE_MACHINE_ARN: 'sm',
  });
  job = { jobId, status: 'PROCESSING', contentType: 'application/pdf', expiresAt: Date.now() / 1000 + 60, originalText: original };
  updates = [];
  stub(DynamoDBDocumentClient as never, (name, input) => {
    if (name === 'GetCommand') return { Item: job };
    if (name === 'UpdateCommand' && input.ExpressionAttributeNames) {
      const values = Object.fromEntries(Object.entries(input.ExpressionAttributeNames as Record<string, string>)
        .map(([k, field]) => [field, input.ExpressionAttributeValues[k.replace('#k', ':v')]]));
      updates.push(values);
      Object.assign(job, values);
    }
    return {};
  });
});

const run = <E, R>(handler: (e: E) => Promise<R>, event: E) => handler(event);

async function pdfBytes(pages: number) {
  const pdf = await PDFDocument.create();
  for (let i = 0; i < pages; i++) pdf.addPage();
  return pdf.save();
}
const serve = (bytes: Uint8Array) =>
  stub(S3Client, (name) => name === 'HeadObjectCommand'
    ? { ContentLength: bytes.length }
    : { Body: { transformToByteArray: async () => bytes } });

describe('validate', () => {
  it('accepts a short PDF', async () => {
    serve(await pdfBytes(2));
    expect(await run(validate, { jobId })).toEqual({ jobId, kind: 'pdf' });
  });
  it('rejects too many pages', async () => {
    serve(await pdfBytes(11));
    expect(await run(validate, { jobId })).toEqual({ jobId, errorCode: 'TOO_MANY_PAGES' });
  });
  it('rejects content that does not match the declared type', async () => {
    serve(new TextEncoder().encode('<html>'));
    expect(await run(validate, { jobId })).toEqual({ jobId, errorCode: 'INVALID_FILE' });
  });
});

describe('OCR', () => {
  const sample = (name: string) => new Uint8Array(readFileSync(`public/samples/fictional-${name}`));
  it.each([['benefits-renewal.pdf', 'pdf'], ['water-shutoff.png', 'image']] as const)('reads every figure in %s', async (name, kind) => {
    serve(sample(name));
    expect(await run(ocr, { jobId, kind })).toEqual({ jobId });
    const index = JSON.parse(readFileSync('public/samples/index.json', 'utf8')) as { file: string; text: string }[];
    const source = index.find((s) => s.file === `fictional-${name}`)!.text;
    const values = (text: string) => extractItems(text).map((i) => i.value).sort();
    expect(values(job.originalText as string)).toEqual(values(source));
  }, 60_000);
  it('reports a PDF with no text layer and a broken file', async () => {
    serve(await pdfBytes(1));
    expect(await run(ocr, { jobId, kind: 'pdf' })).toEqual({ jobId, errorCode: 'NO_TEXT' });
    serve(new TextEncoder().encode('%PDF broken'));
    expect(await run(ocr, { jobId, kind: 'pdf' })).toEqual({ jobId, errorCode: 'OCR_FAILED' });
  });
});

describe('mask and summarize', () => {
  const match = { sensitiveInformationPolicy: { piiEntities: [{ match: 'Jordan Sample', type: 'NAME' }] } };
  const reply = { what_it_says: 'You owe money.', what_you_must_do: ['Pay it.'], deadline: 'Pay by March 5, 2027.', amounts: ['$10'], agency_contact: null };

  it('masks before the model call and restores after it', async () => {
    stub(BedrockRuntimeClient, () => ({ assessments: [match] }));
    await run(mask, { jobId });
    expect(job.maskedText).not.toContain('Jordan');

    let request = '';
    stub(BedrockRuntimeClient, (_, input) => {
      request = JSON.stringify(input);
      return { stopReason: 'end_turn', output: { message: { content: [{ text: JSON.stringify({ ...reply, what_it_says: '[NAME_1] owes money.' }) }] } } };
    });
    await run(summarize, { jobId });
    expect(request).not.toContain('Jordan');
    expect((job.latest as any).summary.what_it_says).toBe('Jordan Sample owes money.');
    expect(await run(evaluateFn, { jobId })).toEqual({ jobId, retry: false });
    expect(job.status).toBe('SUCCEEDED');
    expect(logs.join()).not.toContain('Jordan');
  });
  it('stops at a notice that is not English', async () => {
    job.originalText = 'Su pago está vencido. Envíe el formulario a nuestra oficina antes de la fecha límite.';
    expect(await run(mask, { jobId })).toEqual({ jobId, errorCode: 'NOT_ENGLISH' });
  });
  it('reports a guardrail block', async () => {
    stub(BedrockRuntimeClient, () => ({ stopReason: 'guardrail_intervened' }));
    expect(await run(summarize, { jobId })).toEqual({ jobId, errorCode: 'MODEL_BLOCKED' });
  });
  it('rejects bad model output without logging it', async () => {
    stub(BedrockRuntimeClient, () => ({ stopReason: 'end_turn', output: { message: { content: [{ text: 'Jordan Sample' }] } } }));
    await expect(run(summarize, { jobId })).rejects.toMatchObject({ name: 'InvalidModelOutput', message: 'InvalidModelOutput' });
    expect(logs.join()).not.toContain('Jordan');
  });
});

describe('fail and api', () => {
  it('marks system failures', async () => {
    expect(await run(fail, { jobId, errorCode: 'MASKING_FAILED' })).toEqual({ jobId, system: true });
    expect(job.status).toBe('FAILED');
  });
  const get = () => run(api, { resource: '/jobs/{id}', httpMethod: 'GET', pathParameters: { id: jobId }, body: null } as never);
  it('rejects an expired result that TTL has not deleted', async () => {
    job.expiresAt = Date.now() / 1000 - 1;
    expect((await get()).statusCode).toBe(410);
  });
  it('returns the failure message and the app origin', async () => {
    Object.assign(job, { status: 'FAILED', errorCode: 'NOT_ENGLISH' });
    const out = await get();
    expect(JSON.parse(out.body).message).toBe('No readable notice was found. This demo supports English notices only.');
    expect(out.headers?.['Access-Control-Allow-Origin']).toBe('https://app.example');
  });
  it('rejects a file that is too large', async () => {
    const out = await run(api, { resource: '/jobs', httpMethod: 'POST', body: JSON.stringify({ contentType: 'image/png', size: 11 * 1024 * 1024 }) } as never);
    expect(out.statusCode).toBe(400);
  });
});

describe('try to fool the checks', () => {
  const call = (body: unknown) => run(tryFn, { pathParameters: { id: jobId }, body: JSON.stringify(body) } as never);
  const summary = { what_it_says: 'A bill.', what_you_must_do: ['Pay $10 by March 5, 2027.'], deadline: null, amounts: [], agency_contact: null };

  it('accepts only the fixed list of mistakes', async () => {
    expect((await call({ mistake: 'ignore the letter' })).statusCode).toBe(400);
  });
  it('reports what caught a planted mistake and leaves the summary alone', async () => {
    Object.assign(job, { status: 'SUCCEEDED', best: { summary } });
    stub(BedrockRuntimeClient, () => ({ stopReason: 'end_turn', output: { message: { content: [{ text: '{"problems":[{"n":2}]}' }] } } }));
    const out = JSON.parse((await call({ mistake: 'action_reversed' })).body);
    expect(out.reading).toEqual(['Do not pay $10 by March 5, 2027.']);
    expect(out.code).toEqual([]);
    expect(job.best).toEqual({ summary });
  });
});
