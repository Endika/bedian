// Generated from src/server/combat/viewHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownFace } from '../../domain/board/BoardToken.ts';
import type { TokenSide } from '../../domain/board/GridMap.ts';
import type { TurnResources } from '../../domain/combat/CombatBrief.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { BoardStore, CampaignRoles, SeatHolders } from '../board/ports.ts';
import { isUuid } from '../ids.ts';
import { parseViewBody } from './combatBody.ts';
import { mayGoReckless } from './featurePlan.ts';
import type { CombatantRow, CombatStore, Controller, Fighter, Fighters } from './ports.ts';
import { type Threat, threatsTo } from './reactors.ts';
import { type Member, type Slot, slotsOf } from './turnOrder.ts';

export type ViewError =
  'invalid_request' | 'campaign_not_found' | 'forbidden' | 'player_not_found' | 'unavailable';

/** What a creature has left of its turn; the game master and the one who plays it are told. */
export type Resources = TurnResources;

/**
 * A slot of the order as one viewer is told it. What the viewer does not see is a bare slot: no name, no side, no
 * ids, no count and no number of initiative.
 */
export type CombatEntry = {
  position: number;
  initiative: number | null;
  current: boolean;
  /** Null for a slot the viewer does not see: «Desconocido». */
  label: string | null;
  side: TokenSide | null;
  tokenIds: string[];
  /** How many of the slot the viewer sees. */
  count: number;
  mine: boolean;
  /** Who plays the slot; null for one the viewer does not see. */
  controller: Controller | null;
  /** What the first creature of the slot has left; `creatures` says it of each. */
  resources?: Resources;
  creatures?: { tokenId: string; resources: Resources }[];
};

export type CombatView = { id: string; version: number; round: number; entries: CombatEntry[] };

export type ViewReply = { ok: true; combat: CombatView | null } | { ok: false; error: ViewError };

export type ViewHandlerDeps = {
  store: BoardStore;
  roles: CampaignRoles;
  seats: SeatHolders;
  combats: CombatStore;
  fighters: Fighters;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
};

const unseen = (slot: Slot, current: boolean): CombatEntry => ({
  position: slot.position,
  initiative: null,
  current,
  label: null,
  side: null,
  tokenIds: [],
  count: 0,
  mine: false,
  controller: null,
});

/**
 * What the server tells a person of the combat of a table: the order, who has the turn, and what the person's own
 * creatures have left of theirs. Anyone of the table may ask. The game master may ask as `'gm'` for the truth, as
 * the group, or as any player or seat holder; a player is told what the group sees and nothing else. What the
 * group does not see is a bare slot, and what is seen goes under the face of the creature (its disguise's name
 * and side). It writes nothing.
 */
export function createViewHandler(deps: ViewHandlerDeps) {
  const { store, roles, seats, combats, fighters, combatFor } = deps;

  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, viewer } = request;
    const role = await roles.roleOf(campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    if (role === 'player' && viewer !== 'party') return { ok: false, error: 'forbidden' };
    if (
      isUuid(viewer) &&
      (await roles.roleOf(campaignId, viewer)) !== 'player' &&
      !(await seats.holdsSeat(campaignId, viewer))
    ) {
      return { ok: false, error: 'player_not_found' };
    }

    const combat = await combats.current(campaignId);
    if (!combat) return { ok: true, combat: null };
    const campaign = await combats.campaignOf(campaignId);
    const policy = campaign && combatFor(campaign.profileId);
    const board = await store.load(combat.boardId);
    if (!campaign || !policy || !board) return { ok: false, error: 'unavailable' };

    const truth = viewer === 'gm';
    const person = isUuid(viewer) ? viewer : userId;
    const slots = slotsOf(combat, board);
    const owned = (slot: Slot) => slot.tokens.some(({ ownerId }) => ownerId === person);
    const told = (slot: Slot) =>
      truth ? slot.members : slot.members.filter(({ token }) => isShownToPlayers(token));
    const toldResources = (slot: Slot) => truth || owned(slot);
    const skills = await fighters.of(
      { campaignId, profileId: campaign.profileId },
      slots.flatMap((slot) => told(slot).map(({ token }) => token)),
    );
    const everyone = slots.flatMap((slot) =>
      told(slot).flatMap(({ token, row }) => {
        const fighter = skills.get(token.id);
        return fighter ? [{ token, row, fighter }] : [];
      }),
    );

    const entries = slots.map((slot): CombatEntry => {
      const current = slot.position === combat.position;
      const seen = told(slot);
      const first = seen[0];
      if (!first) return unseen(slot, current);
      const { token: lead, row } = first;
      const face = truth ? lead : { ...lead, ...shownFace(lead) };
      const entry: CombatEntry = {
        position: slot.position,
        initiative: row.initiative,
        current,
        label: face.label,
        side: face.side,
        tokenIds: seen.map(({ token }) => token.id),
        count: seen.length,
        mine: owned(slot),
        controller: row.controller,
      };
      if (!toldResources(slot)) return entry;
      const left = (member: Member) =>
        resourcesOf(
          policy,
          member.token,
          member.row,
          skills.get(member.token.id) ?? PLAIN_SKILL,
          threatsTo(member.token, member.row, everyone, policy),
        );
      return {
        ...entry,
        resources: left(first),
        creatures: seen.map((member) => ({ tokenId: member.token.id, resources: left(member) })),
      };
    });
    return {
      ok: true,
      combat: { id: combat.id, version: combat.version, round: combat.round, entries },
    };
  };
}

type Skill = Pick<Fighter, 'attacksPerAction' | 'features'>;

const PLAIN_SKILL: Skill = { attacksPerAction: 1 };

export function resourcesOf(
  policy: CombatPolicy,
  token: BoardToken,
  row: CombatantRow,
  { attacksPerAction, features }: Skill,
  threats?: Threat[],
): Resources {
  const allowance = policy.allowance(
    { speedFeet: token.speedFeet, attacksPerAction },
    { conditions: token.conditions, exhaustion: token.exhaustion, dodging: row.dodging },
  );
  const movementFeet = allowance.movementFeet + row.dashes * allowance.dashFeet;
  const started = row.attacksMade > 0;
  return {
    movementFeet,
    movementLeftFeet: Math.max(0, movementFeet - row.movedFeet),
    action: allowance.canAct && !row.actionUsed,
    bonus: allowance.canAct && !row.bonusUsed,
    reaction: allowance.canReact && !row.reactionUsed,
    holdReaction: row.holdReaction,
    ...(threats && { threats }),
    ...(features && {
      features: features
        .filter(({ id }) => id !== 'reckless-attack' || mayGoReckless(row))
        .map(({ id, economy, counter, cost = 1, spent }) => ({
          id,
          economy,
          uses: counter && {
            left: Math.max(0, Math.floor((counter.max - spent) / cost)),
            max: Math.floor(counter.max / cost),
          },
        })),
    }),
    attacksLeft: started
      ? Math.max(0, allowance.attacksPerAction - row.attacksMade)
      : row.actionUsed
        ? 0
        : allowance.attacksPerAction,
  };
}
