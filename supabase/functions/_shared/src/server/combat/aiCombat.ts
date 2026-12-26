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

/** `alsoIn`: sighted foes left out that fight too; `fallen`: named ones that cannot. */
export type AiStartReply =
  | { ok: true; combatId: string; joined?: number; alsoIn?: string[]; fallen?: string[] }
  | { ok: false; error: StartError | JoinError | 'invalid_request' | 'campaign_not_found' };

export type AiTurn = { combatId: string; round: number; position: number; tokenIds: string[] };

/** With the combat id, as a new combat may reuse the numbers. */
export type CombatTurnRef = { combatId: string; round: number; position: number };

export type AiEndReply = { ok: true; ended: boolean } | { ok: false; error: 'campaign_not_found' };

export type AiSettleReply = FlowReply | { ok: false; error: 'campaign_not_found' };

/** The same `key` rolls and spends once, however often the call is retried. */
export type AiCombat = {
  act(campaignId: string, key: string, tokenId: string, act: unknown): Promise<ActReply>;
  effect(campaignId: string, key: string, request: EffectRequest): Promise<EffectReply>;
  /** Settling inside the step would pass the turn and release the step's lease. */
  start(
    campaignId: string,
    key: string,
    request: { tokenIds: string[]; surprised?: string[] },
  ): Promise<AiStartReply>;
  end(campaignId: string): Promise<AiEndReply>;
  /** Null with no combat. */
  turn(campaignId: string): Promise<AiTurn | null>;
  /** See `playersAreDown`. */
  playsAlone(campaignId: string): Promise<boolean>;
  /** Allies with nothing to play; passed with no model. */
  nothingToPlay(campaignId: string): Promise<boolean>;
  /** With the sheets' hit points; empty with no combat. */
  tokens(campaignId: string): Promise<readonly BoardToken[]>;
  /** A dying character rolls, and a slot that cannot act is passed. */
  settle(campaignId: string, key: string): Promise<AiSettleReply>;
  /** Passing the same turn twice passes once. */
  endTurn(campaignId: string, key: string, turn: CombatTurnRef): Promise<AiSettleReply>;
};

export const GM_SEAT: ActSeat = { role: 'gm', actor: { kind: 'ai_gm' } };

/** Reaches only its seat's creatures and sees what the group sees. */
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

  /** Foes sighted after the start join the fight. */
  async function withLateFoes(campaign: CombatCampaign, state: State, key: string): Promise<State> {
    const inOrder = state.combat.combatants.map(({ tokenId }) => tokenId);
    const tokenIds = foesInSight(state.board.tokens, inOrder);
    if (tokenIds.length === 0) return state;
    const requestKey = await uuidFromKey(sha256, `${key}:late`, 0);
    const { campaignId } = state.board;
    const joined = await join(seat, campaign, { campaignId, requestKey, tokenIds });
    return (joined.ok && (await flow.stateOf(campaignId))) || state;
  }

  /** With `turn`, passes it only if the combat is still on it. */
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
