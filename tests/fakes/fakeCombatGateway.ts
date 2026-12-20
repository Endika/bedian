import type {
  Acted,
  ActRequest,
  CombatEntry,
  CombatError,
  CombatGateway,
  CombatResult,
  CombatView,
  HoldRequest,
} from '../../src/application/combat/CombatGateway';

const COMBAT_ID = 'f0000000-0000-4000-8000-000000000001';

/** A slot of the order the viewer sees, with what a test changes laid over it. */
export const entry = (changes: Partial<CombatEntry> = {}): CombatEntry => ({
  position: 1,
  initiative: 14,
  current: false,
  label: 'Aria',
  side: 'party',
  tokenIds: [],
  count: 1,
  mine: false,
  controller: 'player',
  resources: null,
  creatures: null,
  ...changes,
});

export const combatView = (
  entries: readonly CombatEntry[],
  changes: Partial<CombatView> = {},
): CombatView => ({ id: COMBAT_ID, version: 1, round: 2, entries, ...changes });

export type FakeCombat = CombatGateway & {
  /** What the next `view` calls answer for each viewer; null is no combat. */
  views: Map<string, CombatView | null>;
  /** What each call was, in order: `view:<viewer>`, `end-turn:<round>:<position>:<key>`, `start` and `end`. */
  calls: string[];
  /** The failure every call answers with, while there is one. */
  failure: CombatError | null;
  /** Holds each `view` until the test releases it. */
  hold: boolean;
  held: (() => void)[];
  started: Parameters<CombatGateway['start']>[0][];
  acts: ActRequest[];
  holds: HoldRequest[];
  /** What an act answers with, while there is no failure. */
  acted: Acted;
};

/** A combat kept in memory: a test says what the server would tell each viewer. */
export function createFakeCombat(initial: CombatView | null = null): FakeCombat {
  const answer = <T>(value: T): CombatResult<T> =>
    fake.failure ? { ok: false, error: fake.failure } : { ok: true, value };
  const fake: FakeCombat = {
    views: new Map([['party', initial]]),
    calls: [],
    failure: null,
    hold: false,
    held: [],
    started: [],
    acts: [],
    holds: [],
    acted: { round: 2, position: 1, attack: null, saves: [] },
    async view(_campaignId, viewer) {
      fake.calls.push(`view:${viewer}`);
      const shown = fake.views.get(viewer) ?? null;
      if (fake.hold) await new Promise<void>((release) => fake.held.push(release));
      return answer(shown);
    },
    async start(request) {
      fake.calls.push('start');
      fake.started.push(request);
      return answer({ combatId: COMBAT_ID, ended: false as const, round: 1, position: 1 });
    },
    async endTurn({ round, position, requestKey }) {
      fake.calls.push(`end-turn:${round}:${position}:${requestKey}`);
      return answer({ ended: false as const, round, position: position + 1 });
    },
    async act(request) {
      fake.calls.push(`act:${request.requestKey}`);
      fake.acts.push(request);
      return answer(fake.acted);
    },
    async holdReaction(request) {
      fake.calls.push(`hold:${request.tokenId}:${request.hold}`);
      fake.holds.push(request);
      return answer(true as const);
    },
    async end() {
      fake.calls.push('end');
      return answer(true);
    },
  };
  return fake;
}
