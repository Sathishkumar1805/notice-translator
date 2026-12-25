import { isErrorCode, SYSTEM_ERRORS } from '../../shared/errors';
import { log, logged, requireJob, updateJob, type State } from './common';

export const handler = logged<State, State>('fail', (e) => e.jobId, async ({ jobId, errorCode }) => {
  const code = isErrorCode(errorCode) ? errorCode : 'INTERNAL';
  const job = await requireJob(jobId);
  // A failed retry must not throw away a summary we already have.
  if (job.best) {
    await updateJob(jobId, { status: 'SUCCEEDED' });
    return { jobId, system: SYSTEM_ERRORS.has(code) };
  }
  await updateJob(jobId, { status: 'FAILED', errorCode: code });
  log({ fn: 'fail', jobId, errorCode: code });
  return { jobId, system: SYSTEM_ERRORS.has(code) };
});
