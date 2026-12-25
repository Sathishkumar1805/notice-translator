import { decideRetry, pickBetter } from '../../shared/summarize';
import { log, logged, requireJob, updateJob, type State } from './common';

export const handler = logged<State, State>('evaluate', (e) => e.jobId, async ({ jobId }) => {
  const job = await requireJob(jobId);
  if (!job.latest || !job.retry) throw new Error('nothing to evaluate');
  const best = pickBetter(job.best, job.latest);
  const { retry, ...state } = decideRetry(job.latest, job.retry);
  await updateJob(jobId, { best, retry: state, ...(retry ? {} : { status: 'SUCCEEDED' as const }) });
  log({ fn: 'evaluate', jobId, retry, missing: job.latest.missing.length, grade: job.latest.grades.rewrite });
  return { jobId, retry };
});
