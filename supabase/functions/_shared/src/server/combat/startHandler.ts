// Generated from src/server/combat/startHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { Rng } from '../../domain/shared/Rng.ts';
import type { BoardReader, CampaignRoles } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { parseStartBody, type StartBody } from './combatBody.ts';
import { groupNameOf, groupSees, initiativeLines, markerLines, turnLines } from './combatLog.ts';
import type { CombatRoller, CombatRollFailure } from './combatRoller.ts';
import { type Group, groupsOf, orderOf, type Playing, type RolledGroup } from './initiative.ts';
import type {
  CastSeats,
  CombatCampaign,
  CombatEvent,
  CombatStore,
  Fighters,
  NewCombatant,
} from './ports.ts';
import { isDying, isUp } from './standing.ts';
import type { FlowContext, FlowReply, TurnFlow } from './turnFlow.ts';
import { idsFromKey } from './uuidFromKey.ts';

/**
 * The most groups of creatures that roll at the start of a combat. A person may make 60 rolls a minute and the
 * start of a combat takes one per group, so this leaves the table room for what it rolls around it.
 */
export const MAX_GROUPS = 40;

/** What is drawn to break a tie that nothing else breaks. */
const TIEBREAK_MAX = 1_000_000;

export type StartError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'combat_running'
  | 'not_active_board'
  | 'board_not_found'
  | 'token_not_found'
  | 'token_down'
  | 'no_foes'
  | 'too_many_groups'
  | 'rate_limited'
  | 'conflict'
  | 'unavailable';

export type StartReply =
  | ({ ok: true; combatId: string } & Extract<FlowReply, { ok: true }>)
  | { ok: false; error: StartError };

export type BeginDeps = {
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  seats: CastSeats;
  /** How a rule profile plays a fight, or null for a profile this server does not know. */
  combatFor(profileId: string): CombatPolicy | null;
  roller: CombatRoller;
  rng: Rng;
  sha256: Sha256;
};

export type StartHandlerDeps = BeginDeps & {
  roles: CampaignRoles;
  flow: TurnFlow;
};

/** Who starts the combat: the lines name `actor`, and `startedBy` is the person, none when the AI does. */
export type Beginner = { actor: EventActor; startedBy: string | null };

export type BeginReply =
  { ok: true; combatId: string; context: FlowContext } | { ok: false; error: StartError };

export type StartRequest = Pick<StartBody, 'campaignId' | 'requestKey' | 'tokenIds' | 'surprised'>;

/** Who plays each token of a campaign: a companion from its seat, a character with an owner, and the game master the rest. */
export async function playingOf(
  seats: CastSeats,
  campaignId: string,
  tokens: readonly BoardToken[],
): Promise<(token: BoardToken) => Playing> {
  const characterIds = tokens.flatMap(({ characterId }) => (characterId ? [characterId] : []));
  const cast = await seats.of(campaignId, characterIds);
  return (token) => {
    const seat = cast.get(token.characterId as string);
    if (seat?.ai) return { controller: 'companion', seatId: seat.seatId };
    if (token.side === 'party' && token.ownerId !== null) {
      return { controller: 'player', seatId: null };
    }
    return { controller: 'gm', seatId: null };
  };
}

/** Each group rolls its initiative as the owner of the campaign, under the next keys of the request. */
export async function rollGroups(
  { fighters, roller }: Pick<BeginDeps, 'fighters' | 'roller'>,
  policy: CombatPolicy,
  campaign: CombatCampaign,
  request: Pick<StartRequest, 'campaignId' | 'requestKey'>,
  groups: readonly Group[],
  tokens: readonly BoardToken[],
  ids: () => Promise<string>,
): Promise<{ ok: true; groups: RolledGroup[] } | { ok: false; error: CombatRollFailure }> {
  const skills = await fighters.of(
    { campaignId: request.campaignId, profileId: campaign.profileId },
    tokens,
  );
  const rolled: RolledGroup[] = [];
  for (const group of groups) {
    const modifier = skills.get(group.lead.id)?.initiativeModifier ?? 0;
    const name = groupNameOf(group.tokens);
    const result = await roller({
      campaignId: request.campaignId,
      rollerId: campaign.ownerId,
      requestKey: await ids(),
      spec: policy.initiativeSpec(modifier, { surprised: group.surprised }),
      purpose: name === null ? 'Iniciativa' : `Iniciativa de ${name}`,
      visibility: groupSees(group.tokens) ? 'public' : 'gm',
    });
    if (!result.ok) return result;
    rolled.push({ group, modifier, roll: result.roll });
  }
  return { ok: true, groups: rolled };
}

/**
 * Begins the combat of a table without settling its first turn: the creatures named, which must be on the active
 * board, roll initiative (identical creatures once, together), the order is kept, and the answer carries what the
 * first turn is settled with, which the caller does when it is ready (see `createStartHandler`). The dice are the
 * server's, rolled as the owner of the campaign with keys that come from the request, so asking again meets the same
 * rolls and the same combat. Nothing is taken from the request but the ids of the tokens and which of them are
 * surprised.
 *
 * A token that is fallen or dead is refused, not left out: the game master said who fights. There must be a foe
 * on its feet. A character that is dying or stable may be in the order, and takes no turn until it is up.
 */
export function createCombatBegin(deps: BeginDeps) {
  const { store, combats, seats, combatFor, rng, sha256 } = deps;

  return async (
    who: Beginner,
    campaign: CombatCampaign,
    request: StartRequest,
  ): Promise<BeginReply> => {
    const policy = combatFor(campaign.profileId);
    if (!policy) return { ok: false, error: 'unavailable' };
    const { actor } = who;
    const ids = idsFromKey(sha256, request.requestKey);
    const combatId = await ids();
    const context = { actor, campaign, policy, nextId: ids };

    const running = await combats.current(request.campaignId);
    if (running) {
      return running.id === combatId
        ? { ok: true, combatId, context }
        : { ok: false, error: 'combat_running' };
    }

    const board = campaign.activeBoardId ? await store.load(campaign.activeBoardId) : null;
    if (!board) return { ok: false, error: 'board_not_found' };
    const tokens = request.tokenIds.map((id) => board.tokens.find((token) => token.id === id));
    if (!tokens.every((token): token is BoardToken => token !== undefined)) {
      return { ok: false, error: 'token_not_found' };
    }
    if (!tokens.every(canFight)) {
      return { ok: false, error: 'token_down' };
    }
    if (!tokens.some((token) => token.side === 'foe' && isUp(token))) {
      return { ok: false, error: 'no_foes' };
    }

    const groups = groupsOf(
      tokens,
      new Set(request.surprised),
      await playingOf(seats, request.campaignId, tokens),
    );
    if (groups.length > MAX_GROUPS) return { ok: false, error: 'too_many_groups' };
    const rolled = await rollGroups(deps, policy, campaign, request, groups, tokens, ids);
    if (!rolled.ok) return rolled;
    const order = orderOf(policy, rolled.groups, () => rng.nextInt(0, TIEBREAK_MAX));
    const events: CombatEvent[] = markerLines(actor, { combatId, step: 'start', round: 1 });
    for (const { rolled: one } of order) {
      events.push(
        ...(await initiativeLines(actor, one.roll, one.group.tokens, one.group.surprised, ids)),
      );
    }
    events.push(...markerLines(actor, { combatId, step: 'round', round: 1 }));
    const [first] = order as [(typeof order)[number]];
    const opening = first.rolled.group.tokens.filter((token) => isUp(token) || isDying(token));
    if (opening.length > 0) {
      events.push(...(await turnLines(actor, combatId, 1, opening, ids)));
    }

    const begun = await combats.begin({
      combatId,
      campaignId: request.campaignId,
      boardId: board.id,
      combatants: order.flatMap(({ rolled: one, position }) =>
        one.group.tokens.map(
          (token): NewCombatant => ({
            tokenId: token.id,
            position,
            initiative: one.roll.total,
            initiativeBonus: one.modifier,
            surprised: one.group.surprised,
            controller: one.group.controller,
            seatId: one.group.seatId,
          }),
        ),
      ),
      events,
      startedBy: who.startedBy,
    });
    return begun.ok ? { ok: true, combatId, context } : begun;
  };
}

/**
 * Starts the combat of a table, for its game master, and passes the turn to whoever is first, settling a character
 * that begins its turn dying. See `createCombatBegin` for the rest.
 */
export function createStartHandler(deps: StartHandlerDeps) {
  const { roles, combats, flow } = deps;
  const begin = createCombatBegin(deps);

  return async (userId: string, body: unknown): Promise<StartReply> => {
    const request = parseStartBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    if (role !== 'gm') return { ok: false, error: 'forbidden' };
    const campaign = await combats.campaignOf(request.campaignId);
    if (!campaign) return { ok: false, error: 'campaign_not_found' };
    const begun = await begin(
      { actor: { kind: 'person', userId }, startedBy: userId },
      campaign,
      request,
    );
    if (!begun.ok) return begun;
    const state = await flow.stateOf(request.campaignId);
    const reply: FlowReply = state
      ? await flow.run(begun.context, state, false)
      : { ok: false, error: 'unavailable' };
    return settled(begun.combatId, reply);
  };
}

const settled = (combatId: string, reply: FlowReply): StartReply =>
  reply.ok ? { ...reply, combatId } : reply;
