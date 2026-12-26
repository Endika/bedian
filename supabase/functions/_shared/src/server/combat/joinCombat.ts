// Generated from src/server/combat/joinCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { InitiativeEntry } from '../../domain/mechanics/CombatPolicy.ts';
import { MAX_COMBATANTS } from './combatBody.ts';
import { initiativeLines } from './combatLog.ts';
import type { CombatRollFailure } from './combatRoller.ts';
import { groupsOf, type RolledGroup } from './initiative.ts';
import type { CombatCampaign, CombatEvent, NewCombatant } from './ports.ts';
import {
  type BeginDeps,
  type Beginner,
  playingOf,
  rollGroups,
  type StartRequest,
} from './startHandler.ts';
import { slotsOf } from './turnOrder.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type JoinError =
  | 'no_combat'
  | 'board_not_found'
  | 'token_not_found'
  | 'token_down'
  | 'already_in_combat'
  | 'too_many_groups'
  | 'turn_moved'
  | 'unavailable'
  | CombatRollFailure;

/** `joined` is how many creatures were added; none when every one of them was in the order already. */
export type JoinReply =
  { ok: true; combatId: string; joined: number } | { ok: false; error: JoinError };

/** What a creature that is in the order already is to the new one when they tie on everything: it goes first. */
const TIEBREAK_MAX = 1_000_000;

/** The creatures that are added; none is surprised when it does not say. */
export type JoinRequest = Omit<StartRequest, 'surprised'> &
  Partial<Pick<StartRequest, 'surprised'>>;

type Entry = InitiativeEntry & ({ rolled: RolledGroup } | { rolled: null; rows: NewCombatant[] });

/**
 * Adds creatures to the combat that is on, for whoever runs it: they roll initiative as at the start (identical ones
 * once, together) and take their place in the order, ahead of the creatures that tie with them; the order of the others
 * does not change and the turn stays with whoever has it. The rolls come from the request, so asking again meets the
 * same rolls, and a request whose creatures are all in the order already is the same one asked again: it says
 * so and does nothing. A creature that is in and another that is not is refused, as is one that has fallen or died.
 */
export function createCombatJoin(deps: BeginDeps) {
  const { store, combats, seats, combatFor, rng, sha256 } = deps;

  return async (
    who: Pick<Beginner, 'actor'>,
    campaign: CombatCampaign,
    request: JoinRequest,
  ): Promise<JoinReply> => {
    const policy = combatFor(campaign.profileId);
    if (!policy) return { ok: false, error: 'unavailable' };
    const combat = await combats.current(request.campaignId);
    if (!combat) return { ok: false, error: 'no_combat' };
    const board = await store.load(combat.boardId);
    if (!board) return { ok: false, error: 'board_not_found' };
    const tokens = request.tokenIds.map((id) => board.tokens.find((token) => token.id === id));
    if (!tokens.every((token): token is BoardToken => token !== undefined)) {
      return { ok: false, error: 'token_not_found' };
    }
    const inOrder = tokens.filter(({ id }) =>
      combat.combatants.some(({ tokenId }) => tokenId === id),
    );
    if (inOrder.length === tokens.length) return { ok: true, combatId: combat.id, joined: 0 };
    if (inOrder.length > 0) return { ok: false, error: 'already_in_combat' };
    if (tokens.some((token) => !canFight(token))) {
      return { ok: false, error: 'token_down' };
    }
    if (combat.combatants.length + tokens.length > MAX_COMBATANTS) {
      return { ok: false, error: 'too_many_groups' };
    }

    const ids = idsFromKey(sha256, request.requestKey);
    const groups = groupsOf(
      tokens,
      new Set(request.surprised),
      await playingOf(seats, request.campaignId, tokens),
    );
    const rolled = await rollGroups(deps, policy, campaign, request, groups, tokens, ids);
    if (!rolled.ok) return rolled;
    const entries: Entry[] = rolled.groups.map((one) => ({
      ids: one.group.tokens.map(({ id }) => id),
      initiative: one.roll.total,
      modifier: one.modifier,
      side: one.group.lead.side === 'party' ? 'party' : 'foe',
      tiebreak: rng.nextInt(0, TIEBREAK_MAX),
      rolled: one,
    }));
    const slots = slotsOf(combat, board);
    for (const [index, slot] of slots.entries()) {
      const [lead] = slot.members as [(typeof slot.members)[number]];
      entries.push({
        ids: slot.tokens.map(({ id }) => id),
        initiative: lead.row.initiative,
        modifier: lead.row.initiativeBonus,
        side: lead.token.side === 'party' ? 'party' : 'foe',
        tiebreak: TIEBREAK_MAX + slots.length - index,
        rolled: null,
        rows: slot.members.map(({ row }) => ({
          tokenId: row.tokenId,
          position: 0,
          initiative: row.initiative,
          initiativeBonus: row.initiativeBonus,
          surprised: row.surprised,
          controller: row.controller,
          seatId: row.seatId,
        })),
      });
    }

    const events: CombatEvent[] = [];
    const combatants: NewCombatant[] = [];
    for (const [index, entry] of policy.order(entries).entries()) {
      const position = index + 1;
      if (entry.rolled) {
        const { group, modifier, roll } = entry.rolled;
        events.push(
          ...(await initiativeLines(who.actor, roll, group.tokens, group.surprised, ids)),
        );
        combatants.push(
          ...group.tokens.map(
            (token): NewCombatant => ({
              tokenId: token.id,
              position,
              initiative: roll.total,
              initiativeBonus: modifier,
              surprised: group.surprised,
              controller: group.controller,
              seatId: group.seatId,
            }),
          ),
        );
      } else {
        combatants.push(...entry.rows.map((row) => ({ ...row, position })));
      }
    }
    const joined = await combats.join({
      combatId: combat.id,
      round: combat.round,
      position: combat.position,
      combatants,
      events,
    });
    return joined.ok
      ? { ok: true, combatId: combat.id, joined: tokens.length }
      : { ok: false, error: 'turn_moved' };
  };
}
