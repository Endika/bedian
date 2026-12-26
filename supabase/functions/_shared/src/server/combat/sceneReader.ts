// Generated from src/server/combat/sceneReader.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  allegianceOf,
  type BoardToken,
  isShownToPlayers,
  shownFace,
} from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import { ailmentsOf } from '../../domain/board/tokenConditions.ts';
import type {
  BriefCreature,
  BriefSight,
  BriefSlot,
  CombatBrief,
} from '../../domain/combat/CombatBrief.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { ByProfile } from '../ByProfile.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import type { CombatantRow, CombatStore, Fighter, Fighters } from './ports.ts';
import { clearLine } from './reach.ts';
import { isUp } from './standing.ts';
import { resourcesOf, type ViewReply } from './viewHandler.ts';

/** Who reads the combat: the game master knows the truth, a companion only what the party sees. */
export type CombatLens = 'gm' | 'party';

/** The most creatures a creature in turn is told it sees: the nearest, so that a crowd does not fill the scene. */
export const MAX_SIGHTS = 5;

export type CombatReader = {
  /** The combat of the campaign as `lens` reads it, or null when there is none. */
  read(campaignId: string, lens: CombatLens): Promise<CombatBrief | null>;
};

export type CombatReaderDeps = {
  /** The view of a combat as the server tells it to a person: the order is read from it, so that the party is told nothing else. */
  view(userId: string, body: unknown): Promise<ViewReply>;
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  combatFor: ByProfile<CombatPolicy>;
};

/** The combat moved between the two reads of it: the order and the rows are not of the same turn. */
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

/**
 * Whether `other` is a foe of `token` as the reader knows it. The party reads sides by the face of a token, which is
 * what the party believes of it, and sees only what the group is shown. The party is told of the copies as of any
 * other creature, or it would know which one is the real one; only the game master leaves them out.
 */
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

/**
 * What a reader of the combat is told of it, built from the view of the combat for that reader (`combat/view` as the
 * game master, or as the party): the order, with a slot the party does not see left bare. Of the slot in turn the
 * game master is told every creature in full; the party only the characters of its own side, never a foe, a
 * disguised creature or one it does not see, whatever its disguise says.
 */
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
  };
}
