import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { verifyClaims } from '../../shared/bedrock';
import { decideRetry, pickBetter, type Evaluated } from '../../shared/summarize';
import { claimsOf, doubtedClaims, remask } from '../../shared/verify';
import { env, log, logged, requireJob, updateJob, type Job, type State } from './common';

const bedrock = new BedrockRuntimeClient({ maxAttempts: 6 });

/** A failed second reading must not lose the summary; the page then says it did not run. */
async function secondReading(job: Job, best: Evaluated): Promise<Pick<Job, 'doubts' | 'meaningChecked'>> {
  try {
    const placeholders = job.placeholders ?? {};
    const claims = claimsOf(best.summary).map((c) => remask(c, placeholders));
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

export const handler = logged<State, State>('evaluate', (e) => e.jobId, async ({ jobId }) => {
  const job = await requireJob(jobId);
  if (!job.latest || !job.retry) throw new Error('nothing to evaluate');
  const best = pickBetter(job.best, job.latest);
  const { retry, ...state } = decideRetry(job.latest, job.retry);
  const finished = retry ? {} : { ...(await secondReading(job, best)), status: 'SUCCEEDED' as const };
  await updateJob(jobId, { best, retry: state, ...finished });
  log({ fn: 'evaluate', jobId, retry, missing: job.latest.missing.length, grade: job.latest.grades.rewrite });
  return { jobId, retry };
});
