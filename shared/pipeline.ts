import {
  decideRetry, evaluate, missedSentences, parseReply, pickBetter, restoreReply, retryInstructions,
  type Evaluated, type RetryState,
} from './summarize';
import { maskText, type PiiMatch } from './mask';

export interface Services {
  findPii(text: string): Promise<PiiMatch[]>;
  callModel(maskedText: string, extra: string, missed: string[]): Promise<string>;
}

export interface PipelineRun {
  result: Evaluated;
  first: Evaluated;
  modelCalls: number;
  missingRetry: boolean;
  gradeRetry: boolean;
}

/** The same steps the state machine runs, in one process. Used by the evaluation and the local mock. */
export async function runPipeline(originalText: string, services: Services): Promise<PipelineRun> {
  const { masked, placeholders } = maskText(originalText, await services.findPii(originalText));
  let state: RetryState = { usedMissingRetry: false, usedGradeRetry: false };
  let best: Evaluated | undefined;
  let first: Evaluated | undefined;
  let latest: Evaluated | undefined;
  let modelCalls = 0;
  for (;;) {
    const extra = retryInstructions(latest && { missing: latest.missing, grade: latest.grades.rewrite });
    modelCalls++;
    const raw = await services.callModel(masked, extra, missedSentences(masked, latest?.missing ?? []));
    const reply = restoreReply(parseReply(raw, masked), placeholders);
    latest = evaluate(originalText, reply.summary, reply.sources);
    first ??= latest;
    best = pickBetter(best, latest);
    const decision = decideRetry(latest, state);
    state = decision;
    if (!decision.retry) break;
  }
  return { result: best, first, modelCalls, missingRetry: state.usedMissingRetry, gradeRetry: state.usedGradeRetry };
}
