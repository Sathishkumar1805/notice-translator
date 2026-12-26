import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { verifyClaims } from '../../shared/bedrock';
import type { Summary } from '../../shared/schema';
import { claimsOf, doubtedClaims, remask } from '../../shared/verify';
import { env, log, type Job } from './common';

const bedrock = new BedrockRuntimeClient({ maxAttempts: 6 });

/** The model reads a summary against the masked letter. A failure must not lose the summary; the page says it did not run. */
export async function secondReading(job: Job, summary: Summary): Promise<Pick<Job, 'doubts' | 'meaningChecked'>> {
  try {
    const placeholders = job.placeholders ?? {};
    const claims = claimsOf(summary).map((c) => remask(c, placeholders));
    const guardrail = { id: env('GUARDRAIL_ID'), version: env('GUARDRAIL_VERSION') };
    const out = await verifyClaims(bedrock, env('MODEL_ID'), guardrail, job.maskedText ?? '', claims);
    const doubts = doubtedClaims(out.raw, claims, placeholders);
    log({ fn: 'verify', jobId: job.jobId, claims: claims.length, doubts: doubts.length, inputTokens: out.inputTokens, outputTokens: out.outputTokens });
    return { doubts, meaningChecked: true };
  } catch (error) {
    log({ fn: 'verify', jobId: job.jobId, error: error instanceof Error ? error.name : 'UnknownError' });
    return { doubts: [], meaningChecked: false };
  }
}
