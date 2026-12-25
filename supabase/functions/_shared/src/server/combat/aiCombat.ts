// Generated from src/server/combat/aiCombat.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import { parseActBody } from './actBody.ts';
import { type ActCoreDeps, type ActReply, type ActSeat, createActCore } from './actHandler.ts';
import { parseStartBody } from './combatBody.ts';
import { createEffectCore, type EffectDeps, type EffectReply } from './effectHandler.ts';
import type { EffectRequest } from './effectPlan.ts';
import { endCombatAs } from './endHandler.ts';
import { foesInSight } from './foesInSight.ts';
import { createCombatJoin, type JoinError } from './joinCombat.ts';
import type { CombatCampaign } from './ports.ts';
import { type BeginDeps, createCombatBegin, type StartError } from './startHandler.ts';
import { type FlowReply, type State, turnOf } from './turnFlow.ts';
import { currentSlot, hasNothingToPlay, playersAreDown } from './turnOrder.ts';
import { idsFromKey, uuidFromKey } from './uuidFromKey.ts';

export type AiCombatDeps = ActCoreDeps & BeginDeps & EffectDeps;

/**
 * `joined` is how many creatures were added to a combat that was on; it is absent when the call began one. `alsoIn` are the
 * foes in sight that the call left out and that fight too, and `fallen` those it named that cannot fight, which stay out.
 */
export type AiStartReply =
  | { ok: true; combatId: string; joined?: number; alsoIn?: string[]; fallen?: string[] }
  | { ok: false; error: StartError | JoinError | 'invalid_request' | 'campaign_not_found' };

/** Where a combat stands: the turn, and the creatures that are on the board of the slot whose turn it is. */
export type AiTurn = { combatId: string; round: number; position: number; tokenIds: string[] };

/** The turn of a combat that something is about: the combat too, because a new one may begin with the same numbers. */
export type CombatTurnRef = { combatId: string; round: number; position: number };

export type AiEndReply = { ok: true; ended: boolean } | { ok: false; error: 'campaign_not_found' };

export type AiSettleReply = FlowReply | { ok: false; error: 'campaign_not_found' };

/**
 * What the AI does in a combat, for the seat that plays it. Every call has a `key`, a string that names it (the
 * same one every time the same call is made, whatever the step is tried again): the uuids the rolls and the lines
 * are written under come from it, so a call that is made twice rolls and spends once. The AI acts as the owner of
 * the campaign, whose rolls these are, and its lines are its own.
 */
export type AiCombat = {
  /** An attack, a saving throw or an action of the creature of the turn that `seat` plays. */
  act(campaignId: string, key: string, tokenId: string, act: unknown): Promise<ActReply>;
  effect(campaignId: string, key: string, request: EffectRequest): Promise<EffectReply>;
  /**
   * Begins a combat WITHOUT settling its first turn, with every foe the party has in sight, or adds creatures to the one that is on. The first turn of a
   * combat that began here is settled by `settle`, once the step that began it is over: settling it inside the step
   * would pass the turn, and passing it lets go of the lease of the step.
   */
  start(
    campaignId: string,
    key: string,
    request: { tokenIds: string[]; surprised?: string[] },
  ): Promise<AiStartReply>;
  end(campaignId: string): Promise<AiEndReply>;
  /** The turn the combat is on and the creatures of its slot, or null when there is no combat. */
  turn(campaignId: string): Promise<AiTurn | null>;
  /** Whether the AI would play on by itself, as the game master of a table whose players have all fallen (`playersAreDown`). */
  playsAlone(campaignId: string): Promise<boolean>;
  /** Whether the turn is of allies with nothing to play, which is passed on with no model. */
  nothingToPlay(campaignId: string): Promise<boolean>;
  /** The tokens of the board of the combat, with the hit points of the sheets, which the board of the game master leaves out; none when there is no combat. */
  tokens(campaignId: string): Promise<readonly BoardToken[]>;
  /** Settles the turn the combat is on, as the first turn of a combat is when it begins: a character that is dying rolls, and a slot that cannot act is passed. */
  settle(campaignId: string, key: string): Promise<AiSettleReply>;
  /**
   * Passes the turn `turn` on, once the foes that have come into sight are in the order when the AI runs the table, when the combat is still on it: a turn that has moved since, or a combat that is not that
   * one, is left as it is and the answer says where the combat stands. The same turn passed twice passes once.
   */
  endTurn(campaignId: string, key: string, turn: CombatTurnRef): Promise<AiSettleReply>;
};

/** The AI that plays the game master: it reaches every creature. */
export const GM_SEAT: ActSeat = { role: 'gm', actor: { kind: 'ai_gm' } };

/** A companion of the party: it reaches only the creatures its seat plays, as a player does, and sees what the group sees. */
export const companionSeat = (seatId: string): ActSeat => ({
  role: 'player',
  actor: { kind: 'companion', seatId },
  controls: ({ row }) => row.seatId === seatId,
});

const isTurn = ({ combat }: State, turn: CombatTurnRef) =>
  combat.id === turn.combatId && combat.round === turn.round && combat.position === turn.position;

export function createAiCombat(deps: AiCombatDeps, seat: ActSeat): AiCombat {
  const { store, combats, flow, combatFor, sha256 } = deps;
  const act = createActCore(deps);
  const effect = createEffectCore(deps);
  const begin = createCombatBegin(deps);
  const join = createCombatJoin(deps);

  /** The combat with the foes that have come into sight since it began, which fight from now on as those in sight at its start do. */
  async function withLateFoes(campaign: CombatCampaign, state: State, key: string): Promise<State> {
    const inOrder = state.combat.combatants.flatMap(({ tokenId }) => tokenId ?? []);
    const tokenIds = foesInSight(state.board.tokens, inOrder);
    if (tokenIds.length === 0) return state;
    const requestKey = await uuidFromKey(sha256, `${key}:late`, 0);
    const { campaignId } = state.board;
    const joined = await join(seat, campaign, { campaignId, requestKey, tokenIds, surprised: [] });
    return (joined.ok && (await flow.stateOf(campaignId))) || state;
  }

  /** Settles the turn the combat is on, or, given `turn`, passes it if the combat is still on it. */
  async function pass(
    campaignId: string,
    key: string,
    turn?: CombatTurnRef,
  ): Promise<AiSettleReply> {
    const campaign = await combats.campaignOf(campaignId);
    const policy = campaign && combatFor(campaign.profileId);
    if (!campaign || !policy) return { ok: false, error: 'campaign_not_found' };
    const state = await flow.stateOf(campaignId);
    if (!state) return { ok: true, ended: true };
    if (turn && !isTurn(state, turn)) return turnOf(state);
    const now = campaign.gmMode === 'ia' ? await withLateFoes(campaign, state, key) : state;
    return flow.run(
      { actor: seat.actor, campaign, policy, nextId: idsFromKey(sha256, key) },
      now,
      turn !== undefined,
    );
  }

  return {
    async act(campaignId, key, tokenId, what) {
      const request = parseActBody({
        campaignId,
        requestKey: await uuidFromKey(sha256, key, 0),
        tokenId,
        act: what,
      });
      if (!request) return { ok: false, error: 'invalid_request' };
      const campaign = await combats.campaignOf(campaignId);
      return campaign ? act(seat, campaign, request) : { ok: false, error: 'campaign_not_found' };
    },

    async effect(campaignId, key, request) {
      const campaign = await combats.campaignOf(campaignId);
      if (!campaign) return { ok: false, error: 'unavailable' };
      return effect(seat.actor, campaign, campaignId, await uuidFromKey(sha256, key, 0), request);
    },

    async start(campaignId, key, { tokenIds, surprised }) {
      const request = parseStartBody({
        campaignId,
        requestKey: await uuidFromKey(sha256, key, 0),
        tokenIds,
        surprised,
      });
      if (!request) return { ok: false, error: 'invalid_request' };
      const campaign = await combats.campaignOf(campaignId);
      if (!campaign) return { ok: false, error: 'campaign_not_found' };
      const running = await combats.current(campaignId);
      if (running) {
        const began = await uuidFromKey(sha256, request.requestKey, 0);
        if (running.id === began) return { ok: true, combatId: running.id };
        return join(seat, campaign, request);
      }
      const board = campaign.activeBoardId ? await store.load(campaign.activeBoardId) : null;
      if (!board) return { ok: false, error: 'board_not_found' };
      const alsoIn = foesInSight(board.tokens, request.tokenIds);
      const down = new Set(board.tokens.filter((token) => !canFight(token)).map(({ id }) => id));
      const fallen = request.tokenIds.filter((id) => down.has(id));
      const standing = (ids: readonly string[]) => ids.filter((id) => !down.has(id));
      const everybody = {
        ...request,
        tokenIds: [...standing(request.tokenIds), ...alsoIn],
        surprised: standing(request.surprised),
      };
      const begun = await begin({ actor: seat.actor, startedBy: null }, campaign, everybody);
      if (!begun.ok) return begun;
      return {
        ok: true,
        combatId: begun.combatId,
        ...(alsoIn.length > 0 ? { alsoIn } : {}),
        ...(fallen.length > 0 ? { fallen } : {}),
      };
    },

    async end(campaignId) {
      return { ok: true, ended: await endCombatAs(deps, seat.actor, campaignId) };
    },

    async turn(campaignId) {
      const state = await flow.stateOf(campaignId);
      if (!state) return null;
      const { combat, board } = state;
      return {
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        tokenIds: currentSlot(combat, board).tokens.map(({ id }) => id),
      };
    },

    async playsAlone(campaignId) {
      const state = await flow.stateOf(campaignId);
      if (state === null || !playersAreDown(state.combat, state.board)) return false;
      return (await combats.campaignOf(campaignId))?.gmMode === 'ia';
    },

    async nothingToPlay(campaignId) {
      const state = await flow.stateOf(campaignId);
      return state !== null && hasNothingToPlay(currentSlot(state.combat, state.board));
    },

    async tokens(campaignId) {
      return (await flow.stateOf(campaignId))?.board.tokens ?? [];
    },

    async settle(campaignId, key) {
      return pass(campaignId, key);
    },

    async endTurn(campaignId, key, turn) {
      return pass(campaignId, key, turn);
    },
  };
}
