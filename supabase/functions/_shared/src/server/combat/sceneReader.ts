// Generated from src/server/combat/sceneReader.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  allegianceOf,
  type BoardToken,
  isShownToPlayers,
  shownFace,
} from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import { ailmentsOf } from '../../domain/board/tokenConditions.ts';
import type { HealingLeft } from '../../domain/character/ClassFeatures.ts';
import type {
  BriefCreature,
  BriefSight,
  BriefSlot,
  CombatBrief,
} from '../../domain/combat/CombatBrief.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import { isHealingFeature } from './healingFeature.ts';
import type { CombatantRow, CombatStore, Fighter, Fighters, FightTable } from './ports.ts';
import { clearLine } from './reach.ts';
import { isUp } from './standing.ts';
import { resourcesOf, type ViewReply } from './viewHandler.ts';

/** The game master knows the truth, a companion only what the party sees. */
export type CombatLens = 'gm' | 'party';

/** The nearest, so a crowd does not fill the scene. */
export const MAX_SIGHTS = 5;

export type CombatReader = {
  read(campaignId: string, lens: CombatLens): Promise<CombatBrief | null>;
  /** What each token has left to mend with, by token id. */
  healing(
    table: FightTable,
    tokens: readonly BoardToken[],
  ): Promise<ReadonlyMap<string, readonly HealingLeft[]>>;
};

export type CombatReaderDeps = {
  /** The order is read from it, so the party is told nothing more. */
  view(userId: string, body: unknown): Promise<ViewReply>;
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  combatFor: ByProfile<CombatPolicy>;
};

/** The combat moved between the two reads. */
const MOVED = 'moved';

const failed = (): never => {
  throw new Error('combat lookup failed');
};

type Reading = {
  lens: CombatLens;
  board: LoadedBoard;
  rows: readonly CombatantRow[];
  policy: CombatPolicy;
  fighters: ReadonlyMap<string, Fighter>;
};

const healingOf = ({ features }: Fighter): HealingLeft[] =>
  features?.flatMap(({ id, counter, spent, cost = 1 }) =>
    counter && isHealingFeature(id)
      ? [{ id, left: Math.max(0, counter.max - spent), max: counter.max, cost }]
      : [],
  ) ?? [];

/** The party counts copies too, or it would know which is real. */
function hostileTo(token: BoardToken, other: BoardToken, lens: CombatLens): boolean {
  const side = lens === 'gm' ? other.side : shownFace(other).side;
  return (
    (lens === 'party' || other.copyOf === null) &&
    other.side !== 'ambient' &&
    allegianceOf(side) !== allegianceOf(token.side) &&
    isUp(other) &&
    (lens === 'gm' ? !other.hidden : isShownToPlayers(other))
  );
}

function sightsOf(token: BoardToken, { lens, board }: Reading): BriefSight[] {
  return board.tokens
    .filter((other) => hostileTo(token, other, lens) && clearLine(board.map, token, other))
    .map((other) => ({
      tokenId: other.id,
      name: lens === 'gm' ? other.label : shownFace(other).label,
      feet: distanceFeet(board.map, token, other),
    }))
    .sort((a, b) => a.feet - b.feet || a.tokenId.localeCompare(b.tokenId))
    .slice(0, MAX_SIGHTS);
}

function creatureOf(token: BoardToken, reading: Reading): BriefCreature {
  const fighter = reading.fighters.get(token.id) as Fighter;
  const row = reading.rows.find(({ tokenId }) => tokenId === token.id) as CombatantRow;
  return {
    tokenId: token.id,
    name: token.label,
    hitPoints:
      token.hpCurrent === null || token.hpMax === null
        ? null
        : { current: token.hpCurrent, max: token.hpMax },
    armorClass: fighter.armorClass ?? null,
    conditions: ailmentsOf(token),
    resources: resourcesOf(reading.policy, token, row, fighter),
    ...(fighter.divineSpark === undefined ? {} : { divineSpark: fighter.divineSpark }),
    attacks: fighter.attacks ?? [],
    saves: (fighter.saves ?? []).map(({ name, abilityId, dc, damage, halfOnSuccess }) => ({
      name,
      abilityId,
      dc,
      damage,
      halfOnSuccess,
    })),
    sees: sightsOf(token, reading),
  };
}

/** The party is never told a foe, a disguised creature or one it does not see in full. */
export function createCombatReader(deps: CombatReaderDeps): CombatReader {
  const { view, store, combats, fighters, combatFor } = deps;

  async function once(
    campaignId: string,
    lens: CombatLens,
  ): Promise<CombatBrief | null | typeof MOVED> {
    const combat = await combats.current(campaignId);
    if (combat === null) return null;
    const campaign = (await combats.campaignOf(campaignId)) ?? failed();
    const told = await view(campaign.ownerId, { campaignId, viewer: lens });
    if (!told.ok) return failed();
    if (told.combat === null || told.combat.version !== combat.version) return MOVED;
    const policy = combatFor(campaign.profileId) ?? failed();
    const board = (await store.load(combat.boardId)) ?? failed();

    const slots = told.combat.entries.map(
      (entry): BriefSlot => ({
        position: entry.position,
        name: entry.label,
        side: entry.side,
        count: entry.count,
        current: entry.current,
      }),
    );
    const turn = told.combat.entries.find(({ current }) => current);
    const acting = board.tokens.filter(
      (token) => turn?.tokenIds.includes(token.id) && (lens === 'gm' || token.side === 'party'),
    );
    const skills = await fighters.of({ campaignId, profileId: campaign.profileId }, acting);
    const reading: Reading = { lens, board, rows: combat.combatants, policy, fighters: skills };
    return {
      round: combat.round,
      slots,
      creatures: acting.map((token) => creatureOf(token, reading)),
    };
  }

  return {
    async read(campaignId, lens) {
      const first = await once(campaignId, lens);
      if (first !== MOVED) return first;
      const second = await once(campaignId, lens);
      return second === MOVED ? failed() : second;
    },

    async healing(table, tokens) {
      const found = await fighters.of(table, tokens);
      return new Map([...found].map(([id, fighter]) => [id, healingOf(fighter)]));
    },
  };
}
