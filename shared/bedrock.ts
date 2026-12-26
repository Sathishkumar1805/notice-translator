import { ApplyGuardrailCommand, ConverseCommand, type BedrockRuntimeClient } from '@aws-sdk/client-bedrock-runtime';
import { chunkText, type PiiMatch } from './mask';
import { SYSTEM_PROMPT, userPrompt } from './summarize';
import { VERIFY_PROMPT, verifyData } from './verify';

export interface Guardrail {
  id: string;
  version: string;
}

export async function findPiiWithGuardrail(client: BedrockRuntimeClient, guardrail: Guardrail, text: string) {
  const matches: PiiMatch[] = [];
  let units = 0;
  for (const chunk of chunkText(text)) {
    const out = await client.send(new ApplyGuardrailCommand({
      guardrailIdentifier: guardrail.id,
      guardrailVersion: guardrail.version,
      source: 'INPUT',
      outputScope: 'FULL',
      content: [{ text: { text: chunk } }],
    }));
    units += out.usage?.sensitiveInformationPolicyUnits ?? 0;
    for (const assessment of out.assessments ?? [])
      for (const entity of assessment.sensitiveInformationPolicy?.piiEntities ?? [])
        if (entity.match && entity.type) matches.push({ type: entity.type, match: entity.match });
  }
  return { matches, units };
}

export async function converse(client: BedrockRuntimeClient, modelId: string, guardrail: Guardrail, maskedText: string, extra: string, missed: string[] = []) {
  const { instructions, data } = userPrompt(maskedText, extra, missed);
  const out = await client.send(new ConverseCommand({
    modelId,
    system: [{ text: SYSTEM_PROMPT }],
    // guardContent marks the notice as the part the prompt attack filter reads.
    messages: [{ role: 'user', content: [{ text: instructions }, { guardContent: { text: { text: data } } }] }],
    inferenceConfig: { maxTokens: 8000 },
    guardrailConfig: { guardrailIdentifier: guardrail.id, guardrailVersion: guardrail.version },
  }));
  return {
    blocked: out.stopReason === 'guardrail_intervened' || out.stopReason === 'content_filtered',
    raw: (out.output?.message?.content ?? []).map((block) => block.text ?? '').join(''),
    stopReason: out.stopReason,
    inputTokens: out.usage?.inputTokens ?? 0,
    outputTokens: out.usage?.outputTokens ?? 0,
  };
}

/** Second reading: which statements of the summary does the letter not support? */
export async function verifyClaims(client: BedrockRuntimeClient, modelId: string, guardrail: Guardrail, maskedText: string, claims: string[]) {
  const out = await client.send(new ConverseCommand({
    modelId,
    system: [{ text: VERIFY_PROMPT }],
    messages: [{ role: 'user', content: [{ text: 'Check the claims.' }, { guardContent: { text: { text: verifyData(maskedText, claims) } } }] }],
    inferenceConfig: { maxTokens: 4000, temperature: 0 },
    guardrailConfig: { guardrailIdentifier: guardrail.id, guardrailVersion: guardrail.version },
  }));
  if (out.stopReason !== 'end_turn') throw new Error('check not completed');
  return {
    raw: (out.output?.message?.content ?? []).map((block) => block.text ?? '').join(''),
    inputTokens: out.usage?.inputTokens ?? 0,
    outputTokens: out.usage?.outputTokens ?? 0,
  };
}
