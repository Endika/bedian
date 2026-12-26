// Generated from src/server/combat/turnFlow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { CombatPolicy } from '../../domain/mechanics/CombatPolicy.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import type { EventActor } from '../gamelog/ports.ts';
import {
  deathSaveLines,
  effectLines,
  groupNameOf,
  groupSees,
  markerLines,
  turnLines,
} from './combatLog.ts';
import type { CombatRoller } from './combatRoller.ts';
import type { LastingEffects, TurnEdge } from './lastingEffects.ts';
import type { CombatCampaign, CombatEvent, CombatStore, StoredCombat } from './ports.ts';
import { isDying, isUp, vitalOf } from './standing.ts';
import { acts, currentSlot, hasStandingFoe, nextStop, type Stop, slotsOf } from './turnOrder.ts';
import { idsFromKey } from './uuidFromKey.ts';

export type FlowFailure = 'rate_limited' | 'conflict' | 'unavailable';

/** Where the combat stands when a pass of turns is over: still on, with the turn that follows, or ended. */
export type FlowReply =
  | { ok: true; ended: false; round: number; position: number }
  | { ok: true; ended: true }
  | { ok: false; error: FlowFailure };

export type TurnFlowDeps = {
  store: BoardReader;
  combats: CombatStore;
  roller: CombatRoller;
  sha256: Sha256;
  /** What the spells that are kept up do as a turn begins or ends. */
  lasting: LastingEffects;
  /** The most turns one request passes; the number of slots plus one, which is more than a lap needs. */
  passLimit?: number;
};

/** Who is acting and for whom: the person whose request this is, and the rules the campaign plays by. */
export type FlowContext = {
  actor: EventActor;
  campaign: CombatCampaign;
  policy: CombatPolicy;
  /** The ids that tie the two lines of one thing together; the same ones every time the request is made. */
  nextId: () => Promise<string>;
};

export type State = { combat: StoredCombat; board: LoadedBoard };

type Arrival =
  { ok: true; state: State; acts: boolean; saved: boolean } | { ok: false; reply: FlowReply };

const ENDED: FlowReply = { ok: true, ended: true };

/** The turn the combat is on. */
export const turnOf = ({ combat }: State): FlowReply => ({
  ok: true,
  ended: false,
  round: combat.round,
  position: combat.position,
});

/** The most a death save is tried again when the board moved under it. */
const SAVE_ATTEMPTS = 2;

/**
 * The turns of a combat: passing them on and settling the ones that begin with a roll. A character that is dying rolls
 * its death save as its turn begins, and that save is made on its own, with keys that come from the combat, the round
 * and the character and not from the request, so a request that fell half way and is made again never rolls twice.
 */
export function createTurnFlow({
  store,
  combats,
  roller,
  sha256,
  lasting,
  passLimit,
}: TurnFlowDeps) {
  async function stateOf(campaignId: string): Promise<State | null> {
    const combat = await combats.current(campaignId);
    const board = combat && (await store.load(combat.boardId));
    return combat && board ? { combat, board } : null;
  }

  /** Where the turn stands now, after someone else may have moved it. */
  async function standing(campaignId: string): Promise<FlowReply> {
    const state = await stateOf(campaignId);
    return state ? turnOf(state) : ENDED;
  }

  async function finishWithoutFoes(ctx: FlowContext, { combat }: State): Promise<FlowReply> {
    const events = markerLines(ctx.actor, {
      combatId: combat.id,
      step: 'end',
      round: combat.round,
      reason: 'no_foes',
    });
    await combats.finish(combat.id, events, ctx.policy.fightConditions);
    return ENDED;
  }

  /** The death save of one dying character, made once whatever happens to the request. */
  async function deathSave(
    ctx: FlowContext,
    combat: StoredCombat,
    tokenId: string,
  ): Promise<{ ok: true; moved: boolean } | { ok: false; error: FlowFailure }> {
    const owner: EventActor = { kind: 'person', userId: ctx.campaign.ownerId };
    for (let attempt = 0; attempt < SAVE_ATTEMPTS; attempt += 1) {
      const board = await store.load(combat.boardId);
      const token = board?.tokens.find(({ id }) => id === tokenId);
      if (!board || !token || !isDying(token)) return { ok: true, moved: false };
      const ids = idsFromKey(sha256, `death-save:${combat.id}:${combat.round}:${token.id}`);
      const requestKey = await ids();
      const name = groupNameOf([token]);
      const rolled = await roller({
        campaignId: combat.campaignId,
        rollerId: ctx.campaign.ownerId,
        requestKey: await ids(),
        spec: '1d20',
        purpose: name === null ? 'Salvación contra muerte' : `Salvación contra muerte de ${name}`,
        visibility: groupSees([token]) ? 'public' : 'gm',
      });
      if (!rolled.ok) return rolled;
      const before = vitalOf(token);
      const after = ctx.policy.deathSave(before, rolled.roll.total, rolled.roll.natural);
      const revived = after.status === 'up';
      const succeeded = revived || after.deathSuccesses > before.deathSuccesses;
      const events: CombatEvent[] = [
        ...(await deathSaveLines(
          owner,
          rolled.roll,
          token,
          succeeded ? 'success' : 'failure',
          ids,
        )),
        ...(await lifeEffect(owner, after.status, after.hitPoints, token, ids)),
      ];
      const applied = await combats.apply({
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        requestKey,
        boardId: board.id,
        boardVersion: board.version,
        tokens: [
          {
            id: token.id,
            deathSuccesses: after.deathSuccesses,
            deathFailures: after.deathFailures,
            stable: after.status === 'stable',
            ...(revived
              ? { conditions: token.conditions.filter((id) => id !== 'unconscious') }
              : {}),
          },
        ],
        sheets: revived ? [{ characterId: token.characterId, current: after.hitPoints }] : [],
        spent: [],
        events,
      });
      if (applied.applied || applied.reason === 'replayed') return { ok: true, moved: false };
      if (applied.reason === 'turn_moved') return { ok: true, moved: true };
    }
    return { ok: false, error: 'unavailable' };
  }

  /**
   * Arrives at the slot the turn is on: its dying characters roll their saves. One that fell this very round did so in
   * its own turn, to an attack its walk provoked, and its first save is the one of its next turn.
   */
  async function arrive(ctx: FlowContext, state: State): Promise<Arrival> {
    const slot = currentSlot(state.combat, state.board);
    const fell = new Set(
      state.combat.combatants
        .filter(({ fellRound }) => fellRound === state.combat.round)
        .map(({ tokenId }) => tokenId),
    );
    const dying = slot.tokens.filter((token) => isDying(token) && !fell.has(token.id));
    if (dying.length === 0) return { ok: true, state, acts: acts(slot), saved: false };
    for (const token of dying) {
      const saved = await deathSave(ctx, state.combat, token.id);
      if (!saved.ok) return { ok: false, reply: saved };
      if (saved.moved) return { ok: false, reply: await standing(state.combat.campaignId) };
    }
    const fresh = await stateOf(state.combat.campaignId);
    if (!fresh) return { ok: false, reply: ENDED };
    return {
      ok: true,
      state: fresh,
      acts: acts(currentSlot(fresh.combat, fresh.board)),
      saved: true,
    };
  }

  /** Lets the spells that are kept up act on the creatures of the slot whose turn begins or ends, and says how the combat is left. */
  async function endure(
    ctx: FlowContext,
    state: State,
    when: TurnEdge,
  ): Promise<{ ok: true; state: State } | { ok: false; reply: FlowReply }> {
    const { combat, board } = state;
    const tokenIds = currentSlot(combat, board).tokens.map(({ id }) => id);
    const hit = await lasting(ctx, combat, board, tokenIds, when);
    if (hit === 'none') return { ok: true, state };
    if (hit === 'moved') return { ok: false, reply: await standing(combat.campaignId) };
    if (hit !== 'done') return { ok: false, reply: { ok: false, error: hit } };
    const fresh = await stateOf(combat.campaignId);
    return fresh ? { ok: true, state: fresh } : { ok: false, reply: ENDED };
  }

  /** Moves the turn to `stop`, with the lines of the new round and of the turn it begins. */
  async function passTo(ctx: FlowContext, { combat }: State, stop: Stop) {
    const events = [
      ...(stop.round > combat.round
        ? markerLines(ctx.actor, { combatId: combat.id, step: 'round', round: stop.round })
        : []),
      ...(await turnLines(
        ctx.actor,
        combat.id,
        stop.round,
        stop.slot.tokens.filter((token) => isUp(token) || isDying(token)),
        ctx.nextId,
      )),
    ];
    return combats.advance({
      combatId: combat.id,
      round: combat.round,
      position: combat.position,
      nextRound: stop.round,
      nextPosition: stop.slot.position,
      events,
    });
  }

  /**
   * Settles the turn the combat is on and, when `passIfActs`, passes it on if its slot can act; then keeps passing
   * turns until a slot that can act has one. The spells that are kept up act as a turn ends and as the next begins. A
   * character that revives on its save keeps its turn. The combat ends when no foe is left standing. The passes are bounded: a request that stops at the limit leaves the turn where it
   * got to, and the next one goes on from there.
   */
  async function run(ctx: FlowContext, first: State, passIfActs: boolean): Promise<FlowReply> {
    const arrival = await arrive(ctx, first);
    if (!arrival.ok) return arrival.reply;
    let state = arrival.state;
    if (arrival.acts && (arrival.saved || !passIfActs)) return turnOf(state);
    const left = await endure(ctx, state, 'end');
    if (!left.ok) return left.reply;
    state = left.state;
    const limit = passLimit ?? slotsOf(state.combat, state.board).length + 1;
    for (let passes = 0; passes < limit; passes += 1) {
      const slots = slotsOf(state.combat, state.board);
      const stop = hasStandingFoe(slots)
        ? nextStop(slots, state.combat.round, state.combat.position)
        : undefined;
      if (!stop) return finishWithoutFoes(ctx, state);
      const moved = await passTo(ctx, state, stop);
      if (!moved.ok) return standing(state.combat.campaignId);
      const next = await stateOf(state.combat.campaignId);
      if (!next) return ENDED;
      const arrived = await arrive(ctx, next);
      if (!arrived.ok) return arrived.reply;
      const begun = await endure(ctx, arrived.state, 'start');
      if (!begun.ok) return begun.reply;
      state = begun.state;
      if (acts(currentSlot(state.combat, state.board))) return turnOf(state);
    }
    return turnOf(state);
  }

  return { run, stateOf };
}

export type TurnFlow = ReturnType<typeof createTurnFlow>;

async function lifeEffect(
  actor: EventActor,
  status: string,
  hitPoints: number,
  token: BoardToken,
  nextId: () => Promise<string>,
): Promise<CombatEvent[]> {
  if (status === 'up') {
    return effectLines(actor, { what: 'heal', amount: hitPoints }, token, null, nextId);
  }
  if (status === 'stable' || status === 'dead') {
    return effectLines(actor, { what: status }, token, null, nextId);
  }
  return [];
}
