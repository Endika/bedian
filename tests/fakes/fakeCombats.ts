import type { BoardToken } from '../../src/domain/board/BoardToken';
import type { DirectSpell } from '../../src/domain/character/DirectSpell';
import type { MoveSpend } from '../../src/server/board/ports';
import type {
  AdvanceResult,
  ApplyOutsideResult,
  ApplyResult,
  BeginResult,
  Casters,
  CastSeat,
  CastSeats,
  CombatantRow,
  CombatCampaign,
  CombatEvent,
  CombatStore,
  Fighter,
  Fighters,
  FightTable,
  JoinResult,
  StoredCombat,
  TokenChange,
} from '../../src/server/combat/ports';
import type { FakeBoardStore } from './fakeBoardStore';

export type FakeCombats = CombatStore & {
  campaign: CombatCampaign;
  /** Every line written, in order, whatever call wrote it. */
  events: CombatEvent[];
  /** The combat as it is now, or null. */
  combat: StoredCombat | null;
  /** The temporary hit points the sheets were left with, by character. */
  temporaries: Map<string, number>;
  /** The conditions that the last combat to end took with it, or null while none has ended. */
  ended: readonly string[] | null;
  /** The features used, in order. */
  uses: { characterId: string; counterId: string; max: number; uses?: number }[];
  /** The slots spent, in order. */
  slots: { characterId: string; key: string; was: number }[];
  /** The keys of the actions applied. */
  keys: string[];
  /** The next call of this kind throws, as a crash would, before it writes anything. */
  crashOn(call: 'apply' | 'advance' | 'finish' | 'join' | 'applyOutside'): void;
  /** Writes what a move provoked, as the move does with the walk: the feet of the walker, the attacks, and its fall. */
  writeMoveAttack(tokenId: string, spend: MoveSpend, boardVersion: number): Promise<void>;
  /** Runs before the next `apply` or `applyOutside` takes its look at the board, so a test can move it from under the action. */
  beforeApply(hook: () => void): void;
};

/** What a creature spends of its turn, renewed when its turn begins. */
const rested: Omit<
  CombatantRow,
  | 'tokenId'
  | 'position'
  | 'initiative'
  | 'initiativeBonus'
  | 'surprised'
  | 'controller'
  | 'seatId'
  | 'holdReaction'
  | 'fellRound'
  | 'aftermath'
> = {
  movedFeet: 0,
  dashes: 0,
  actionUsed: false,
  bonusUsed: false,
  attacksMade: 0,
  disengaged: false,
  dodging: false,
  reactionUsed: false,
  surged: false,
  marks: [],
};

/** What a creature is born with in the order: its turn fresh, and no switch or fall. */
const born = { ...rested, holdReaction: false, fellRound: null, aftermath: [] };

const touched = (token: BoardToken, change: TokenChange): void => {
  if (change.hpCurrent !== undefined) token.hpCurrent = change.hpCurrent;
  if (change.conditions !== undefined) token.conditions = [...change.conditions];
  if (change.exhaustion !== undefined) token.exhaustion = change.exhaustion;
  if (change.to) Object.assign(token, change.to);
  token.deathSaves = {
    successes: change.deathSuccesses ?? token.deathSaves.successes,
    failures: change.deathFailures ?? token.deathSaves.failures,
    stable: change.stable ?? token.deathSaves.stable,
  };
};

/**
 * An in-memory combat with the semantics of the database functions of PR7: one combat per campaign, the turn that
 * is expected, the key that makes an action a no-op the second time, and the version of the board that must be the
 * one the caller saw. What is applied goes onto the tokens of the fake board.
 */
export function createFakeCombats(boards: FakeBoardStore): FakeCombats {
  const crashes = new Set<string>();
  let hook: (() => void) | null = null;
  const crash = (call: 'apply' | 'advance' | 'finish' | 'join' | 'applyOutside') => {
    if (crashes.delete(call)) throw new Error(`${call} crashed`);
  };
  const fake: FakeCombats = {
    campaign: {
      ownerId: 'owner',
      profileId: 'srd-5.2',
      gmMode: 'ia',
      activeBoardId: boards.board.id,
    },
    events: [],
    combat: null,
    ended: null,
    keys: [],
    temporaries: new Map(),
    uses: [],
    slots: [],
    crashOn: (call) => crashes.add(call),
    beforeApply: (run) => {
      hook = run;
    },
    async writeMoveAttack(tokenId, spend, boardVersion) {
      const { attack } = spend;
      const row = fake.combat?.combatants.find((one) => one.tokenId === tokenId);
      if (!attack || !row) throw new Error('no attack to write');
      row.movedFeet += spend.feet;
      const written = await fake.apply({
        combatId: spend.combatId,
        round: spend.round,
        position: spend.position,
        requestKey: attack.requestKey,
        boardId: boards.board.id,
        boardVersion,
        tokens: attack.tokens,
        sheets: attack.sheets,
        spent: attack.spent,
        events: attack.events,
      });
      if (!written.applied) throw new Error(`the attacks were not written: ${written.reason}`);
      if (attack.fell) row.fellRound = spend.round;
    },
    campaignOf: async () => structuredClone(fake.campaign),
    current: async () => structuredClone(fake.combat),
    async begin(input): Promise<BeginResult> {
      if (fake.combat) return { ok: false, error: 'combat_running' };
      if (input.boardId !== fake.campaign.activeBoardId) {
        return { ok: false, error: 'not_active_board' };
      }
      fake.combat = {
        id: input.combatId,
        campaignId: input.campaignId,
        boardId: input.boardId,
        round: 1,
        position: Math.min(...input.combatants.map(({ position }) => position)),
        version: 1,
        combatants: input.combatants.map((one) => ({ ...one, ...born })),
      };
      fake.events.push(...input.events);
      return { ok: true, combatId: input.combatId };
    },
    async apply(input): Promise<ApplyResult> {
      crash('apply');
      const run = hook;
      hook = null;
      run?.();
      const { combat } = fake;
      if (!combat || combat.round !== input.round || combat.position !== input.position) {
        return { applied: false, reason: 'turn_moved' };
      }
      if (fake.keys.includes(input.requestKey)) return { applied: false, reason: 'replayed' };
      if (boards.board.version !== input.boardVersion) return { applied: false, reason: 'stale' };
      for (const change of input.tokens) {
        const token = boards.board.tokens.find(({ id }) => id === change.id) as BoardToken;
        touched(token, change);
      }
      for (const change of input.spent) {
        const row = combat.combatants.find(({ tokenId }) => tokenId === change.tokenId);
        if (!row) throw new Error('no such combatant');
        row.movedFeet += change.movedFeet ?? 0;
        row.dashes += change.dashes ?? 0;
        row.attacksMade += change.attacksMade ?? 0;
        row.actionUsed = row.actionUsed || (change.actionUsed ?? false);
        row.bonusUsed = row.bonusUsed || (change.bonusUsed ?? false);
        row.disengaged = row.disengaged || (change.disengaged ?? false);
        row.dodging = row.dodging || (change.dodging ?? false);
        row.reactionUsed = row.reactionUsed || (change.reactionUsed ?? false);
        row.marks = [...row.marks, ...(change.marks ?? [])];
        row.aftermath = change.aftermath ?? row.aftermath;
        if (change.surged) Object.assign(row, { surged: true, actionUsed: false, attacksMade: 0 });
      }
      for (const sheet of input.sheets) {
        for (const token of boards.board.tokens) {
          if (token.characterId === sheet.characterId && sheet.current !== undefined) {
            token.hpCurrent = sheet.current;
          }
        }
        if (sheet.temporary !== undefined) fake.temporaries.set(sheet.characterId, sheet.temporary);
      }
      fake.slots.push(
        ...input.sheets.flatMap(({ characterId, slot }) =>
          slot ? [{ characterId, ...slot }] : [],
        ),
      );
      fake.uses.push(
        ...input.sheets.flatMap(({ characterId, use }) => (use ? [{ characterId, ...use }] : [])),
      );
      if (input.tokens.length > 0 || input.spent.length > 0) boards.board.version += 1;
      fake.keys.push(input.requestKey);
      fake.events.push(...input.events);
      combat.version += 1;
      return { applied: true };
    },
    async applyOutside(input): Promise<ApplyOutsideResult> {
      crash('applyOutside');
      const run = hook;
      hook = null;
      run?.();
      if (fake.combat) return { applied: false, reason: 'combat_running' };
      if (fake.keys.includes(input.requestKey)) return { applied: false, reason: 'replayed' };
      if (boards.board.version !== input.boardVersion) return { applied: false, reason: 'stale' };
      for (const change of input.tokens) {
        touched(boards.board.tokens.find(({ id }) => id === change.id) as BoardToken, change);
      }
      for (const sheet of input.sheets) {
        for (const token of boards.board.tokens) {
          if (token.characterId === sheet.characterId && sheet.current !== undefined) {
            token.hpCurrent = sheet.current;
          }
        }
        if (sheet.temporary !== undefined) fake.temporaries.set(sheet.characterId, sheet.temporary);
      }
      if (input.tokens.length > 0) boards.board.version += 1;
      fake.keys.push(input.requestKey);
      fake.events.push(...input.events);
      return { applied: true };
    },
    async join(input): Promise<JoinResult> {
      crash('join');
      const { combat } = fake;
      if (!combat || combat.round !== input.round || combat.position !== input.position) {
        return { ok: false, reason: 'turn_moved' };
      }
      const holders = combat.combatants
        .filter(({ position }) => position === combat.position)
        .map(({ tokenId }) => tokenId);
      const kept = combat.combatants;
      combat.combatants = input.combatants.map((one) => ({
        ...born,
        ...kept.find(({ tokenId }) => tokenId === one.tokenId),
        ...one,
      }));
      const holder = combat.combatants.find(({ tokenId }) => holders.includes(tokenId));
      const positions = combat.combatants.map(({ position }) => position);
      const later = positions.filter((at) => at >= (combat as StoredCombat).position);
      combat.position = holder
        ? holder.position
        : Math.min(...(later.length > 0 ? later : positions));
      combat.version += 1;
      fake.events.push(...input.events);
      return { ok: true };
    },
    async holdReaction(combatId, tokenId, hold) {
      const row =
        fake.combat?.id === combatId &&
        fake.combat.combatants.find((one) => one.tokenId === tokenId);
      if (!row) return false;
      row.holdReaction = hold;
      (fake.combat as StoredCombat).version += 1;
      return true;
    },
    done: async (_campaignId, requestKey) => fake.keys.includes(requestKey),
    async advance(input): Promise<AdvanceResult> {
      crash('advance');
      const { combat } = fake;
      if (!combat || combat.round !== input.round || combat.position !== input.position) {
        return { ok: false, reason: 'turn_moved' };
      }
      const forward =
        (input.nextRound === combat.round && input.nextPosition > combat.position) ||
        input.nextRound === combat.round + 1;
      if (!forward || !combat.combatants.some(({ position }) => position === input.nextPosition)) {
        throw new Error('that is not the turn that follows');
      }
      combat.combatants = combat.combatants.map((one) =>
        one.position === input.nextPosition ? { ...one, ...rested } : one,
      );
      combat.round = input.nextRound;
      combat.position = input.nextPosition;
      combat.version += 1;
      fake.events.push(...input.events);
      return { ok: true };
    },
    async finish(_combatId, events, ended) {
      crash('finish');
      if (!fake.combat) return false;
      fake.events.push(...events);
      fake.ended = ended;
      const fought = fake.combat.combatants.map(({ tokenId }) => tokenId);
      for (const token of boards.board.tokens) {
        if (!fought.includes(token.id) || token.conditions.includes('unconscious')) continue;
        token.conditions = token.conditions.filter((id) => !ended.includes(id));
      }
      fake.combat = null;
      return true;
    },
  };
  return fake;
}

/** Fighters that are all plain unless a test says otherwise. */
/** The fighters of one table: asking for them at another is a mistake. */
export function createFakeFighters(at: FightTable): Fighters & { fighters: Map<string, Fighter> } {
  const fighters = new Map<string, Fighter>();
  return {
    fighters,
    of: async ({ campaignId, profileId }, tokens) => {
      if (campaignId !== at.campaignId || profileId !== at.profileId) {
        throw new Error(`no fighters at ${campaignId} with ${profileId}`);
      }
      return new Map(
        tokens.map(({ id }) => [
          id,
          fighters.get(id) ?? { initiativeModifier: 0, attacksPerAction: 1 },
        ]),
      );
    },
  };
}

/** The spells a character has ready, by the id of each; what it lacks is not ready. */
export function createFakeCasters(): Casters & {
  known: Map<string, DirectSpell>;
  asked: { campaignId: string; characterId: string; spellId: string; level?: number | undefined }[];
} {
  const known = new Map<string, DirectSpell>();
  const asked: {
    campaignId: string;
    characterId: string;
    spellId: string;
    level?: number | undefined;
  }[] = [];
  return {
    known,
    asked,
    async ready(campaignId, characterId, wanted) {
      asked.push({ campaignId, characterId, ...wanted });
      const spell = known.get(wanted.spellId);
      return spell ? { ok: true, spell } : { ok: false, error: 'spell_not_ready' };
    },
  };
}

export function createFakeCastSeats(): CastSeats & { cast: Map<string, CastSeat> } {
  const cast = new Map<string, CastSeat>();
  return {
    cast,
    of: async (_campaignId, characterIds) =>
      new Map([...cast].filter(([characterId]) => characterIds.includes(characterId))),
  };
}
