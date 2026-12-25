// @vitest-environment node
import { describe, expect, it } from 'vitest';
import asl from '../amplify/statemachine/notice.asl.json';

describe('state machine definition', () => {
  const states = asl.States as Record<string, any>;
  const targets = Object.values(states).flatMap((s) => [
    s.Next, s.Default, ...(s.Choices ?? []).map((c: any) => c.Next), ...(s.Catch ?? []).map((c: any) => c.Next),
  ]).filter(Boolean);

  it('has no dangling or unreachable states', () => {
    expect(targets.filter((t) => !states[t])).toEqual([]);
    expect(Object.keys(states).filter((n) => n !== asl.StartAt && !targets.includes(n))).toEqual([]);
  });
  it('retries and catches every pipeline task', () => {
    for (const [name, s] of Object.entries(states).filter(([n, s]) => s.Type === 'Task' && n !== 'RecordFailure')) {
      expect(s.Retry.length, name).toBeGreaterThan(0);
      expect(s.Catch.some((c: any) => c.ErrorEquals.includes('States.ALL')), name).toBe(true);
    }
  });
});
