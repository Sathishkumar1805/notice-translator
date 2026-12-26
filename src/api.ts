import { ERROR_MESSAGES } from '../shared/errors';
import type { Mistake } from '../shared/mistakes';
import { ALLOWED_TYPES, createdJobSchema, jobViewSchema, MAX_BYTES, trialSchema, type JobView, type Stage, type Trial } from '../shared/schema';
import { apiUrl } from './config';

export class UserError extends Error {}

async function call(path: string, init?: RequestInit): Promise<unknown> {
  const response = await fetch(`${apiUrl}${path}`, init);
  const body = (await response.json().catch(() => ({}))) as { message?: string };
  if (response.status === 429 || response.status === 403)
    throw new UserError(body.message?.startsWith('You have used') ? body.message : 'Too many requests. Please wait a few minutes and try again.');
  if (!response.ok) throw new UserError(body.message ?? ERROR_MESSAGES.INTERNAL);
  return body;
}

export function checkFile(file: File): string | undefined {
  if (!(ALLOWED_TYPES as readonly string[]).includes(file.type) || file.size === 0 || file.size > MAX_BYTES)
    return ERROR_MESSAGES.INVALID_FILE;
  return undefined;
}

export async function submitNotice(file: File): Promise<string> {
  const { jobId, upload } = createdJobSchema.parse(
    await call('/jobs', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contentType: file.type, size: file.size }),
    }),
  );
  const form = new FormData();
  for (const [key, value] of Object.entries(upload.fields)) form.append(key, value);
  form.append('file', file); // S3 requires the file to be the last field.
  const uploaded = await fetch(upload.url, { method: 'POST', body: form });
  if (!uploaded.ok) throw new UserError(ERROR_MESSAGES.INVALID_FILE);
  await call(`/jobs/${jobId}/start`, { method: 'POST' });
  return jobId;
}

export async function waitForResult(jobId: string, signal: AbortSignal, onStage: (stage: Stage) => void, interval = 1500): Promise<JobView> {
  const deadline = Date.now() + 10 * 60 * 1000;
  while (Date.now() < deadline) {
    signal.throwIfAborted();
    const view = jobViewSchema.parse(await call(`/jobs/${jobId}`, { signal }));
    if (view.status === 'SUCCEEDED' || view.status === 'FAILED') return view;
    if (view.stage) onStage(view.stage);
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  throw new UserError(ERROR_MESSAGES.OCR_TIMEOUT);
}

export async function tryMistake(jobId: string, mistake: Mistake): Promise<Trial> {
  return trialSchema.parse(
    await call(`/jobs/${jobId}/try`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ mistake }),
    }),
  );
}
