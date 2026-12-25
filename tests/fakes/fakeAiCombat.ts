import type { AiCombat } from '../../src/server/combat/aiCombat';

type Call = { method: keyof AiCombat; args: unknown[] };

/** An `AiCombat` that remembers what it was asked and answers what it is told to, or that there is no combat. */
export function createFakeAiCombat(): AiCombat & {
  calls: Call[];
  answers: Partial<{ [Method in keyof AiCombat]: Awaited<ReturnType<AiCombat[Method]>> }>;
} {
  const calls: Call[] = [];
  const answers: Partial<{ [Method in keyof AiCombat]: Awaited<ReturnType<AiCombat[Method]>> }> =
    {};
  const answer = <Method extends keyof AiCombat>(method: Method, fallback: unknown) => {
    return async (...args: unknown[]) => {
      calls.push({ method, args });
      return (answers[method] ?? fallback) as never;
    };
  };
  return {
    calls,
    answers,
    act: answer('act', { ok: false, error: 'no_combat' }),
    effect: answer('effect', { ok: false, error: 'unavailable' }),
    start: answer('start', { ok: false, error: 'invalid_request' }),
    end: answer('end', { ok: true, ended: false }),
    turn: answer('turn', null),
    playsAlone: async () => answers.playsAlone ?? false,
    nothingToPlay: async () => answers.nothingToPlay ?? false,
    tokens: async () => answers.tokens ?? [],
    settle: answer('settle', { ok: true, ended: true }),
    endTurn: answer('endTurn', { ok: true, ended: true }),
  } as never;
}
