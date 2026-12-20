import { expect } from 'vitest';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { RestPolicy } from '../../../src/domain/mechanics/RestPolicy';
import { srdRest } from '../../../src/domain/mechanics/srd/srdRest';
import type { CombatRollRequest } from '../../../src/server/combat/combatRoller';
import type {
  RestApplyResult,
  RestBoard,
  RestCampaign,
  RestSheet,
  RestStore,
  RestWrite,
  ShortRestResult,
  ShortRestWrite,
  SpendResult,
  SpendWrite,
  SpentHitDice,
} from '../../../src/server/rest/ports';
import {
  createApplyHandler,
  createPreviewHandler,
  createSpendHandler,
  createViewHandler,
} from '../../../src/server/rest/restHandler';
import { ALDARA, ANA, BOARD_A, BOARD_B, BRUNO, characterToken, GM, sheet } from './restFixtures';

export const OWNER = 'owner-1';

export function world(
  options: {
    policy?: RestPolicy | null;
    roll?: (request: CombatRollRequest) => number | 'fail';
  } = {},
) {
  const state = {
    campaign: { ownerId: OWNER, profileId: 'srd-5.2' } as RestCampaign | null,
    dayNumber: 4,
    combat: false,
    boards: [
      {
        id: BOARD_A,
        version: 7,
        tokens: [
          characterToken(1, ALDARA, { label: 'Aldara', exhaustion: 2 }),
          characterToken(2, BRUNO, { label: 'Bruno', ownerId: ANA }),
        ],
      },
      { id: BOARD_B, version: 3, tokens: [characterToken(3, ALDARA, { label: 'Aldara' })] },
    ] as RestBoard[],
    sheets: new Map<string, RestSheet>([
      [ALDARA, sheet({ updatedAt: 'stamp-a' })],
      [BRUNO, sheet({ updatedAt: 'stamp-b', hitPoints: 20, temporaryHitPoints: 0 })],
    ]),
    spent: new Map<string, SpentHitDice>([[ALDARA, { '10': 1 }]]),
    done: new Set<string>(),
    /** Who may spend hit dice, as the short rest that is open says. */
    window: [] as string[],
    applies: [] as RestApplyResult[],
    writes: [] as RestWrite[],
    shortApplies: [] as ShortRestResult[],
    shorts: [] as ShortRestWrite[],
    spendResults: [] as SpendResult[],
    spends: [] as SpendWrite[],
    reads: 0,
    rolls: [] as CombatRollRequest[],
    daysAsked: [] as string[],
    /** What another call does to the table while this one is writing. */
    meanwhile: null as (() => void) | null,
  };

  const store: RestStore = {
    async campaignOf() {
      return state.campaign;
    },
    async day(campaignId) {
      state.daysAsked.push(campaignId);
      return state.dayNumber;
    },
    async combatRunning() {
      return state.combat;
    },
    async boards() {
      state.reads += 1;
      return state.boards;
    },
    async sheets(profileId, ids) {
      expect(profileId).toBe('srd-5.2');
      return new Map([...state.sheets].filter(([id]) => ids.includes(id)));
    },
    async spent(ids) {
      return new Map([...state.spent].filter(([id]) => ids.includes(id)));
    },
    async window() {
      return state.window;
    },
    async done(_, key) {
      return state.done.has(key);
    },
    async apply(write) {
      state.writes.push(write);
      state.meanwhile?.();
      return state.applies.shift() ?? { applied: true, day: write.day + 1 };
    },
    async openShort(write) {
      state.shorts.push(write);
      return state.shortApplies.shift() ?? { applied: true };
    },
    async spend(write) {
      state.spends.push(write);
      return state.spendResults.shift() ?? { spent: true, healed: write.heal };
    },
  };

  const policy = options.policy === undefined ? srdRest : options.policy;
  const restFor = (profileId: string) => (profileId === 'srd-5.2' ? policy : null);
  const roles = {
    async roleOf(_: string, userId: string) {
      return userId === GM ? ('gm' as const) : userId === ANA ? ('player' as const) : null;
    },
  };
  const roller = async (request: CombatRollRequest) => {
    state.rolls.push(request);
    const rolled = (options.roll ?? (() => 4))(request);
    return rolled === 'fail'
      ? ({ ok: false, error: 'rate_limited' } as const)
      : ({
          ok: true,
          roll: { id: request.requestKey, spec: request.spec, total: rolled, natural: 0 },
        } as const);
  };
  return {
    state,
    view: createViewHandler({ roles, store, restFor }),
    preview: createPreviewHandler({ roles, store, restFor }),
    apply: createApplyHandler({ roles, store, restFor, roller, sha256: webCryptoSha256 }),
    spend: createSpendHandler({ roles, store, restFor, roller, sha256: webCryptoSha256 }),
  };
}
