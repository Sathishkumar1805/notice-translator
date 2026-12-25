import { BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { findPiiWithGuardrail } from '../../shared/bedrock';
import { isEnglish } from '../../shared/language';
import { maskText } from '../../shared/mask';
import { env, log, logged, requireJob, updateJob, type State } from './common';

const bedrock = new BedrockRuntimeClient({});
const MAX_CHARS = 60_000;

export const handler = logged<State, State>('mask', (e) => e.jobId, async ({ jobId }) => {
  await updateJob(jobId, { stage: 'MASKING' });
  const { originalText = '' } = await requireJob(jobId);
  if (originalText.length > MAX_CHARS) return { jobId, errorCode: 'TOO_LONG' };
  if (!isEnglish(originalText)) return { jobId, errorCode: 'NOT_ENGLISH' };

  const guardrail = { id: env('PII_GUARDRAIL_ID'), version: env('PII_GUARDRAIL_VERSION') };
  const { matches, units } = await findPiiWithGuardrail(bedrock, guardrail, originalText);
  const { masked, placeholders } = maskText(originalText, matches);
  await updateJob(jobId, { maskedText: masked, placeholders, retry: { usedMissingRetry: false, usedGradeRetry: false } });
  log({ fn: 'mask', jobId, piiUnits: units, masked: Object.keys(placeholders).length });
  return { jobId };
});
