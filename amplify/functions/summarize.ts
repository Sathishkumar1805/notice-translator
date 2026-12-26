import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { converse } from '../../shared/bedrock';
import { evaluate, missedSentences, NotANotice, parseReply, restoreReply, retryInstructions } from '../../shared/summarize';
import { env, log, logged, requireJob, updateJob, type State } from './common';

const bedrock = new BedrockRuntimeClient({});

export const handler = logged<State, State>('summarize', (e) => e.jobId, async ({ jobId }) => {
  await updateJob(jobId, { stage: 'WRITING' });
  const job = await requireJob(jobId);
  const previous = job.latest && { missing: job.latest.missing, grade: job.latest.grades.rewrite };
  const guardrail = { id: env('GUARDRAIL_ID'), version: env('GUARDRAIL_VERSION') };
  const masked = job.maskedText ?? '';
  const missed = missedSentences(masked, previous?.missing ?? []);
  const out = await converse(bedrock, env('MODEL_ID'), guardrail, masked, retryInstructions(previous), missed);
  log({ fn: 'summarize', jobId, stop: out.stopReason, inputTokens: out.inputTokens, outputTokens: out.outputTokens });
  if (out.blocked) return { jobId, errorCode: 'MODEL_BLOCKED' };

  let reply;
  try {
    reply = restoreReply(parseReply(out.raw, masked), job.placeholders ?? {});
  } catch (error) {
    if (error instanceof NotANotice) return { jobId, errorCode: 'NOT_NOTICE' };
    throw error;
  }
  await updateJob(jobId, { latest: evaluate(job.originalText ?? '', reply.summary, reply.sources) });
  return { jobId };
});
