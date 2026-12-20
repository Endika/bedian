import { webCryptoSha256 } from '../../src/application/dice/verifyCommitment';
import type { TrapRead, TrapStates, ZoneAct } from '../../src/server/board/ports';
import type { TrapDeps } from '../../src/server/board/trapFinish';
import type { EffectReply } from '../../src/server/combat/effectHandler';
import type { EffectRequest } from '../../src/server/combat/effectPlan';
import type { EventActor } from '../../src/server/gamelog/ports';

export type Effect = { campaignId: string; actor: EventActor; key: string; request: EffectRequest };

/** The state of the traps of a board in memory, and what was asked of it. */
export function createFakeTraps(read: TrapRead = { states: [], stepped: [] }) {
  const fake = {
    read,
    reads: 0,
    settles: [] as { boardId: string; zoneId: string; key: string }[],
    acts: [] as {
      boardId: string;
      zoneId: string;
      what: ZoneAct;
      dc: number;
      tokenIds: readonly string[];
    }[],
    effects: [] as Effect[],
    author: { kind: 'ai_gm' } as EventActor,
    /** The answer to an effect, or an error to throw. */
    answer: { ok: true, result: {} } as EffectReply | Error,
    /** What the effect does to the board when it is written. */
    onEffect: (() => {}) as () => void,
    failRead: false,
    failSettle: false,
    boardThere: true,
  };
  const states: TrapStates = {
    async read() {
      fake.reads += 1;
      if (fake.failRead) throw new Error('trap lookup failed');
      return structuredClone(fake.read);
    },
    async settle(boardId, zoneId, key) {
      if (fake.failSettle) throw new Error('trap settle failed');
      fake.settles.push({ boardId, zoneId, key });
    },
    async act(boardId, zoneId, what, { dc, tokenIds }) {
      fake.acts.push({ boardId, zoneId, what, dc, tokenIds });
      if (what === 'rearm' || what === 'disarm') {
        const state = fake.read.states.find((one) => one.zoneId === zoneId);
        if (state) state.armed = what === 'rearm';
        else {
          fake.read.states.push({
            zoneId,
            armed: what === 'rearm',
            timesSprung: 0,
            pendingTokenId: null,
            pendingKey: null,
          });
        }
      }
      return fake.boardThere;
    },
  };
  const deps: TrapDeps = {
    states,
    authorOf: async () => fake.author,
    effect: async (campaignId, actor, key, request) => {
      fake.effects.push({ campaignId, actor, key, request });
      fake.onEffect();
      if (fake.answer instanceof Error) throw fake.answer;
      return fake.answer;
    },
    sha256: webCryptoSha256,
  };
  return { fake, states, deps };
}
