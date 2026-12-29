import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdVision } from '../../../src/domain/mechanics/srd/srdVision';
import { createLanded } from '../../../src/server/board/setOff';
import type { ActSeat } from '../../../src/server/combat/actHandler';
import { createActHandler } from '../../../src/server/combat/actHandler';
import { createTurnHarm } from '../../../src/server/combat/aftermath';
import { type AiCombatDeps, createAiCombat, GM_SEAT } from '../../../src/server/combat/aiCombat';
import type {
  CombatRoll,
  CombatRoller,
  CombatRollFailure,
  CombatRollRequest,
} from '../../../src/server/combat/combatRoller';
import { createEndHandler } from '../../../src/server/combat/endHandler';
import { createEndTurnHandler } from '../../../src/server/combat/endTurnHandler';
import type { KeptEffect } from '../../../src/server/combat/lastingEffects';
import { createStartHandler } from '../../../src/server/combat/startHandler';
import { createTurnFlow } from '../../../src/server/combat/turnFlow';
import { createViewHandler } from '../../../src/server/combat/viewHandler';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import {
  createFakeCasters,
  createFakeCastSeats,
  createFakeCombats,
  createFakeFighters,
} from '../../fakes/fakeCombats';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { sequenceRng } from '../../fakes/sequenceRng';
import { BOARD, board, boardToken } from '../board/boardFixtures';

export const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
export const GM = 'gm';
export const ANA = 'u1';
export const BEN = 'u2';
export const KEY = 'e0000000-0000-4000-8000-000000000001';
export const KEY2 = 'e0000000-0000-4000-8000-000000000002';

const id = (n: number) => `a0000000-0000-4000-8000-0000000000${String(n).padStart(2, '0')}`;
export const ARIA = id(1);
export const BRAN = id(2);
export const GOB1 = id(3);
export const GOB2 = id(4);
export const ORC = id(5);
export const SHADE = id(6);
export const LIA = id(7);

/** The party: Aria (Ana's) and Bran (Ben's) with sheets, and Lia, a companion of the AI; a pair of goblins, an orc, and a hidden foe. */
export const cast = (): BoardToken[] => [
  boardToken({
    id: ARIA,
    ownerId: ANA,
    characterId: 'ch-aria',
    label: 'Aria',
    hpCurrent: 10,
    hpMax: 10,
    visibleToParty: true,
  }),
  boardToken({
    id: BRAN,
    ownerId: BEN,
    characterId: 'ch-bran',
    label: 'Bran',
    hpCurrent: 12,
    hpMax: 12,
  }),
  boardToken({
    id: GOB1,
    side: 'foe',
    ownerId: null,
    monsterId: 'goblin',
    label: 'Goblin',
    hpCurrent: 7,
    hpMax: 7,
    visibleToParty: true,
  }),
  boardToken({
    id: GOB2,
    side: 'foe',
    ownerId: null,
    monsterId: 'goblin',
    label: 'Goblin',
    hpCurrent: 7,
    hpMax: 7,
    visibleToParty: true,
  }),
  boardToken({
    id: ORC,
    side: 'foe',
    ownerId: null,
    monsterId: 'orc',
    label: 'Orco',
    hpCurrent: 15,
    hpMax: 15,
    visibleToParty: true,
  }),
  boardToken({
    id: SHADE,
    side: 'foe',
    ownerId: null,
    monsterId: 'shadow',
    label: 'Sombra',
    hpCurrent: 16,
    hpMax: 16,
    hidden: true,
    visibleToParty: true,
  }),
  boardToken({
    id: LIA,
    ownerId: GM,
    characterId: 'ch-lia',
    label: 'Lia',
    hpCurrent: 9,
    hpMax: 9,
  }),
];

/** A roller whose natural d20 rolls are the ones it is given, in order, and that remembers what it was asked. */
function scriptedRoller(naturals: number[]) {
  const requests: CombatRollRequest[] = [];
  /** Of the next damage rolls, in order. */
  const faces: number[][] = [];
  const made = new Map<string, CombatRoll>();
  let failure: CombatRollFailure | null = null;
  let failAt: { count: number; error: CombatRollFailure } | null = null;
  const roller: CombatRoller = async (request) => {
    requests.push(request);
    if (failAt && requests.length === failAt.count) {
      const { error } = failAt;
      failAt = null;
      return { ok: false, error };
    }
    if (failure) {
      const error = failure;
      failure = null;
      return { ok: false, error };
    }
    const earlier = made.get(request.requestKey);
    if (earlier) return { ok: true, roll: earlier };
    const natural = naturals.shift();
    if (natural === undefined) throw new Error('the script ran out of rolls');
    const modifier = Number(/([+-]\d+)$/.exec(request.spec)?.[1] ?? 0);
    const shown = request.spec.includes('d20') ? undefined : faces.shift();
    const roll = {
      id: request.requestKey,
      spec: request.spec,
      total: natural + modifier,
      natural,
      ...(shown && { faces: shown }),
    };
    made.set(request.requestKey, roll);
    return { ok: true, roll };
  };
  return {
    roller,
    faces,
    requests,
    naturals,
    failOnRequest: (count: number, error: CombatRollFailure) => {
      failAt = { count, error };
    },
    failNext: (error: CombatRollFailure) => {
      failure = error;
    },
  };
}

/** The conditions of the profile, in the order a token keeps them. */
const CONDITIONS = ['blinded', 'poisoned', 'prone', 'restrained', 'unconscious'];

export function world(
  options: { tokens?: BoardToken[]; naturals?: number[]; passLimit?: number; ties?: number[] } = {},
) {
  const boards = createFakeBoardStore(board({ tokens: options.tokens ?? cast() }));
  boards.setRole(GM, 'gm');
  boards.setRole(ANA, 'player');
  boards.setRole(BEN, 'player');
  const combats = createFakeCombats(boards);
  boards.attackSink = {
    used: (key) => combats.keys.includes(key),
    write: combats.writeMoveAttack,
  };
  const fighters = createFakeFighters({ campaignId: CAMPAIGN, profileId: 'srd-5.2' });
  const seats = createFakeCastSeats();
  const dice = scriptedRoller(options.naturals ?? []);
  const sha256 = webCryptoSha256;
  const spells = createFakeCasters();
  const kept: KeptEffect[] = [];
  const lasting = createTurnHarm({
    store: boards,
    combats,
    fighters,
    roller: dice.roller,
    sha256,
    effects: { of: async (ids) => kept.filter(({ casterId }) => ids.includes(casterId)) },
  });
  const flow = createTurnFlow({
    store: boards,
    combats,
    roller: dice.roller,
    sha256,
    lasting,
    ...(options.passLimit === undefined ? {} : { passLimit: options.passLimit }),
  });
  const combatFor = (profileId: string) => (profileId === 'srd-5.2' ? srdCombat : null);
  const visionFor = (profileId: string) => (profileId === 'srd-5.2' ? srdVision : null);
  const rng = sequenceRng(options.ties ?? Array.from({ length: 50 }, () => 0));
  const traps = createFakeTraps();
  const landed = createLanded({ store: boards, visionFor, traps: traps.deps });
  const aiDeps: AiCombatDeps = {
    landed,
    store: boards,
    combats,
    fighters,
    casters: spells,
    seats,
    conditions: { idsOf: async (profileId) => (profileId === 'srd-5.2' ? CONDITIONS : null) },
    roller: dice.roller,
    flow,
    combatFor,
    visionFor,
    rng,
    sha256,
  };
  return {
    aiDeps,
    ai: createAiCombat(aiDeps, GM_SEAT),
    aiAs: (seat: ActSeat) => createAiCombat(aiDeps, seat),
    boards,
    combats,
    fighters,
    spells,
    seats,
    dice,
    kept,
    traps: traps.fake,
    flow,
    start: createStartHandler({
      store: boards,
      roles: boards,
      combats,
      fighters,
      seats,
      combatFor,
      roller: dice.roller,
      flow,
      rng,
      sha256,
    }),
    act: createActHandler({
      roles: boards,
      combats,
      fighters,
      casters: spells,
      flow,
      roller: dice.roller,
      combatFor,
      visionFor,
      sha256,
      landed,
    }),
    endTurn: createEndTurnHandler({ roles: boards, combats, flow, combatFor, sha256 }),
    end: createEndHandler({ roles: boards, combats, combatFor }),
    view: createViewHandler({
      store: boards,
      roles: boards,
      seats: boards,
      combats,
      fighters,
      combatFor,
    }),
    token: (tokenId: string) =>
      boards.board.tokens.find(({ id: other }) => other === tokenId) as BoardToken,
    BOARD,
  };
}
