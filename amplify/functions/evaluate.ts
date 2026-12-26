import { decideRetry, pickBetter } from '../../shared/summarize';
import { log, logged, requireJob, updateJob, type State } from './common';
import { secondReading } from './reading';

export const handler = logged<State, State>('evaluate', (e) => e.jobId, async ({ jobId }) => {
  const job = await requireJob(jobId);
  if (!job.latest || !job.retry) throw new Error('nothing to evaluate');
  const best = pickBetter(job.best, job.latest);
  const { retry, ...state } = decideRetry(job.latest, job.retry);
  const finished = retry ? {} : { ...(await secondReading(job, best.summary)), status: 'SUCCEEDED' as const };
  await updateJob(jobId, { best, retry: state, ...finished });
  log({ fn: 'evaluate', jobId, retry, missing: job.latest.missing.length, grade: job.latest.grades.rewrite });
  return { jobId, retry };
});
