// Generated from src/server/combat/concentration.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { CONCENTRATING } from '../../domain/board/tokenConditions.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { BoardReader, BoardStore, LoadedBoard } from '../board/ports.ts';
import type { CombatRoller } from './combatRoller.ts';
import type { CombatEvent, CombatStore, Fighter, Fighters, TokenChange } from './ports.ts';
import { resolveSaves, type SaveResult } from './saveResolution.ts';
import { isUp } from './standing.ts';
import { idsFromKey } from './uuidFromKey.ts';

/** The spell a character keeps up, and the level it was cast at, 0 for a cantrip. */
export type Concentration = { characterId: string; spellId: string; level: number };

export type ConcentrationStore = {
  /** What each of the characters concentrates on; one that concentrates on nothing is left out. */
  of(characterIds: readonly string[]): Promise<Concentration[]>;
  end(characterId: string): Promise<void>;
  /** Ends whatever the creature of a token concentrates on, be it a character or not. */
  drop(tokenId: string): Promise<void>;
  /** Writes the lines of the save that damage asked for, once for each key, and ends the concentration that it did not keep. */
  tested(test: {
    campaignId: string;
    requestKey: string;
    tokenId: string;
    kept: boolean;
    events: readonly CombatEvent[];
  }): Promise<void>;
};

export type ConcentrationDeps = {
  store: BoardReader;
  combats: CombatStore;
  concentrations: ConcentrationStore;
  fighters: Fighters;
  roller: CombatRoller;
  combatFor: ByProfile<CombatPolicy>;
  sha256: Sha256;
  log(code: string): void;
  /** Hears of each spell that breaks. */
  onLost(campaignId: string, spell: string): void;
};

/**
 * The spells that broke since they were last asked for, by campaign: whoever plays the blow that broke one is told with
 * its result, or goes on telling the spell as if it were there.
 */
export function createLostSpells() {
  const lost = new Map<string, string[]>();
  return {
    add: (campaignId: string, spell: string) => {
      lost.set(campaignId, [...(lost.get(campaignId) ?? []), spell]);
    },
    take: (campaignId: string): readonly string[] => {
      const spells = lost.get(campaignId) ?? [];
      lost.delete(campaignId);
      return spells;
    },
  };
}

/** What was just written of the creatures of a board, under the key of its first line. */
type Written = {
  boardId: string;
  requestKey: string;
  tokens: readonly TokenChange[];
  events: readonly CombatEvent[];
};

const canAct = (policy: CombatPolicy, { speedFeet, conditions, exhaustion }: BoardToken): boolean =>
  // Stryker disable next-line ObjectLiteral,BooleanLiteral: equivalent, only whether it can act is read
  policy.allowance({ speedFeet, attacksPerAction: 1 }, { conditions, exhaustion, dodging: false })
    .canAct;

/** How a spell is told when no sheet says which it is. */
const SOME_SPELL = 'the spell it kept up';

/**
 * Puts to the test the concentration of the creatures that something has just happened to: one that can no longer act
 * loses it, and each blow asks the others for a Constitution save. What happened is written already, so a failure here is
 * logged and the spell goes on.
 */
export function createConcentrationWatch(deps: ConcentrationDeps) {
  const { store, combats, concentrations, fighters, roller, combatFor, sha256 } = deps;

  async function test(
    { requestKey, tokens, events }: Written,
    board: LoadedBoard,
    bearers: readonly BoardToken[],
    held: ReadonlyMap<string | null, string>,
  ): Promise<void> {
    const policy = combatFor(board.profileId);
    const campaign = await combats.campaignOf(board.campaignId);
    if (!policy || !campaign) return;
    const { campaignId } = board;
    const actor = (events[0] as CombatEvent).actor;
    const ids = idsFromKey(sha256, requestKey);
    const lose = ({ label, characterId }: BoardToken) =>
      deps.onLost(campaignId, `${label}: ${held.get(characterId) ?? SOME_SPELL}`);
    const known = await fighters.of(board, bearers);
    for (const token of bearers) {
      if (!isUp(token) || !canAct(policy, token)) {
        await concentrations.drop(token.id);
        lose(token);
        continue;
      }
      const blows = tokens.flatMap((one) =>
        one.id === token.id && one.blows ? one.blows.filter((amount) => amount > 0) : [],
      );
      const unsteadied = new Map([[token.id, known.get(token.id) as Fighter]]);
      for (const damage of blows) {
        const key = await ids();
        const saved = await resolveSaves(
          {
            actor,
            policy,
            nextId: ids,
            roll: async (request) =>
              roller({
                ...request,
                campaignId,
                rollerId: campaign.ownerId,
                requestKey: await ids(),
              }),
          },
          unsteadied,
          {
            save: {
              name: 'Concentración',
              abilityId: 'con',
              dc: policy.concentrationDc(damage),
              damage: [],
              // Stryker disable next-line BooleanLiteral: equivalent, there is no damage to halve
              halfOnSuccess: false,
            },
            source: null,
            targets: [token],
          },
        );
        if (!saved.ok) {
          deps.log(`concentration_${saved.error}`);
          return;
        }
        const kept = (saved.saves[0] as SaveResult).outcome === 'success';
        await concentrations.tested({
          campaignId,
          requestKey: key,
          tokenId: token.id,
          kept,
          events: saved.events,
        });
        if (!kept) {
          lose(token);
          break;
        }
      }
    }
  }

  return async (written: Written): Promise<void> => {
    const touched = new Set(
      written.tokens.filter((one) => one.blows || one.conditions).map(({ id }) => id),
    );
    if (touched.size === 0) return;
    try {
      const board = await store.load(written.boardId);
      if (!board) return;
      const hurt = board.tokens.filter(({ id, copyOf }) => touched.has(id) && copyOf === null);
      const characters = hurt.flatMap(({ characterId }) => characterId ?? []);
      const held = new Map<string | null, string>(
        characters.length === 0
          ? []
          : (await concentrations.of(characters)).map((one) => [one.characterId, one.spellId]),
      );
      const bearers = hurt.filter(
        ({ characterId, conditions }) =>
          conditions.includes(CONCENTRATING) || held.has(characterId),
      );
      if (bearers.length > 0) await test(written, board, bearers, held);
    } catch {
      deps.log('concentration_threw');
    }
  };
}

export type ConcentrationWatch = ReturnType<typeof createConcentrationWatch>;

/** The combats, with the concentration of whoever was hurt put to the test after each thing that is written. */
export const watchedCombats = (combats: CombatStore, watch: ConcentrationWatch): CombatStore => ({
  ...combats,
  async apply(input) {
    const applied = await combats.apply(input);
    if (applied.applied) await watch(input);
    return applied;
  },
  async applyOutside(input) {
    const applied = await combats.applyOutside(input);
    if (applied.applied) await watch(input);
    return applied;
  },
});

/** The boards, with the same test after a walk that provoked attacks. */
export const watchedBoards = (store: BoardStore, watch: ConcentrationWatch): BoardStore => ({
  ...store,
  async moveToken(boardId, tokenId, to, version, sight, spend, ...found) {
    const moved = await store.moveToken(boardId, tokenId, to, version, sight, spend, ...found);
    if (moved.ok && spend?.attack) await watch({ boardId, ...spend.attack });
    return moved;
  },
});
