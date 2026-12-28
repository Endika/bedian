// Generated from src/server/combat/lastingEffects.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type AreaTemplate, areaCells, cellOfCode } from '../../domain/board/areaCells.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { distanceFeet } from '../../domain/board/distance.ts';
import type { GridMap } from '../../domain/board/GridMap.ts';
import { CONCENTRATING } from '../../domain/board/tokenConditions.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import {
  between,
  boolean,
  fields,
  isObject,
  list,
  literal,
  nullable,
  type Parser,
  reader,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import { uuid } from '../body.ts';
import { areaTemplate, MAX_DC, MAX_TARGETS, plainDamage, shortName, slug } from './actBody.ts';
import type { CombatRoller, RollDice } from './combatRoller.ts';
import type { CombatStore, Fighters } from './ports.ts';
import { clearLine, unsheltered } from './reach.ts';
import { resolveSaves } from './saveResolution.ts';
import { isUp } from './standing.ts';
import type { FlowContext, FlowFailure, State } from './turnFlow.ts';
import { idsFromKey } from './uuidFromKey.ts';

const MAX_REACH_FEET = 60;

export const turnEdge = literal('start', 'end');
export type TurnEdge = ReturnType<typeof turnEdge>;

export const againstSave = fields({
  abilityId: literal('str', 'dex', 'con', 'int', 'wis', 'cha'),
  dc: whole(0, MAX_DC),
});

type Reach =
  | { targetIds: readonly string[] }
  | { area: AreaTemplate; beyondFeet: number }
  | { aroundFeet: number };

export type LastingEffect = {
  /** The name in the record. */
  name: string;
  /** `hit`: with each hit of its caster on those it reaches. */
  when: TurnEdge | 'hit';
  /** Null hurts with no save. */
  save: ReturnType<typeof againstSave> | null;
  damage: { dice: string; damageTypeId: string } | null;
  halfOnSuccess: boolean;
  /** Given on a failure. */
  conditionId: string | null;
  reach: Reach;
  /** Never touched. */
  spares: readonly string[];
};

export type KeptEffect = { casterId: string; effect: LastingEffect };

const named = fields({ targetIds: between(1, MAX_TARGETS, uuid) });
const placed = fields({ area: areaTemplate, beyondFeet: whole(0, MAX_REACH_FEET) });
const around = fields({ aroundFeet: whole(1, MAX_REACH_FEET) });
const reach: Parser<Reach> = (value) => {
  if (isObject(value) && 'targetIds' in value) return named(value);
  return isObject(value) && 'area' in value ? placed(value) : around(value);
};

const lastingEffect: Parser<LastingEffect> = where(
  fields({
    name: shortName,
    when: literal('start', 'end', 'hit'),
    save: nullable(againstSave),
    damage: nullable(fields({ dice: plainDamage, damageTypeId: slug })),
    halfOnSuccess: boolean,
    conditionId: nullable(slug),
    reach,
    spares: list(uuid),
  }),
  ({ damage, conditionId }) => damage !== null || conditionId !== null,
);

/** Null when it is not one. */
export const readLastingEffect = reader(lastingEffect);

export type LastingStore = {
  of(tokenIds: readonly string[]): Promise<KeptEffect[]>;
  /** Replaces the caster's effect; true if it concentrates on a spell. */
  keep(kept: KeptEffect): Promise<boolean>;
};

/** A wall shelters who is behind it, seen from the caster or from where the area burns. */
export function reaches(
  map: GridMap,
  { reach: whom, spares }: LastingEffect,
  caster: BoardToken,
  token: BoardToken,
): boolean {
  if (spares.includes(token.id)) return false;
  if ('targetIds' in whom) return whom.targetIds.includes(token.id);
  if ('aroundFeet' in whom) {
    return (
      token.id !== caster.id &&
      distanceFeet(map, caster, token) <= whom.aroundFeet &&
      clearLine(map, caster, token)
    );
  }
  const { x, y } = whom.area;
  return unsheltered(map, { x, y, size: 1 }, areaCells(whom.area, map)).some((code) => {
    const cell = { ...cellOfCode(code), size: 1 };
    return distanceFeet(map, cell, token) <= whom.beyondFeet && clearLine(map, cell, token);
  });
}

export type LastingDeps = {
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  roller: CombatRoller;
  sha256: Sha256;
  effects: Pick<LastingStore, 'of'>;
};

/** With no save nobody rolls, so the ability is never looked at. */
export const NO_SAVE = { abilityId: 'con', dc: null } as const;

/** When the board moved under it. */
export const ATTEMPTS = 2;

export type Hit = 'none' | 'done' | 'moved' | FlowFailure;

export const rollsFor =
  (
    { roller }: Pick<LastingDeps, 'roller'>,
    ctx: FlowContext,
    { campaignId }: State['combat'],
    ids: () => Promise<string>,
  ): RollDice =>
  async (request) =>
    roller({
      ...request,
      campaignId,
      rollerId: ctx.campaign.ownerId,
      requestKey: await ids(),
    });

/** Keys come from combat and round, so a turn passed again never hurts twice. */
export function createLastingEffects(deps: LastingDeps) {
  const { store, combats, fighters, sha256, effects } = deps;

  async function strike(
    ctx: FlowContext,
    combat: State['combat'],
    { casterId, effect }: KeptEffect,
    tokenId: string,
  ): Promise<Hit> {
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const board = await store.load(combat.boardId);
      const standing = (id: string) => board?.tokens.find((one) => one.id === id);
      const caster = standing(casterId);
      const token = standing(tokenId);
      if (!board || !caster?.conditions.includes(CONCENTRATING)) return 'none';
      if (!token || !isUp(token)) return 'none';
      if (!reaches(board.map, effect, caster, token)) return 'none';
      const ids = idsFromKey(
        sha256,
        `lasting:${combat.id}:${combat.round}:${effect.when}:${casterId}:${tokenId}`,
      );
      const requestKey = await ids();
      if (await combats.done(combat.campaignId, requestKey)) return 'done';
      const hit = await resolveSaves(
        {
          actor: ctx.actor,
          policy: ctx.policy,
          nextId: ids,
          roll: rollsFor(deps, ctx, combat, ids),
        },
        await fighters.of(board, [token]),
        {
          save: {
            name: effect.name,
            ...(effect.save ?? NO_SAVE),
            damage: effect.damage === null ? [] : [effect.damage],
            halfOnSuccess: effect.halfOnSuccess,
            conditionId: effect.conditionId,
          },
          source: caster,
          targets: [token],
          dodging: (id) => combat.combatants.some((one) => one.tokenId === id && one.dodging),
        },
      );
      if (!hit.ok) return hit.error;
      if (hit.events.length === 0) return 'none';
      const applied = await combats.apply({
        combatId: combat.id,
        round: combat.round,
        position: combat.position,
        requestKey,
        boardId: board.id,
        boardVersion: board.version,
        tokens: hit.tokens,
        sheets: hit.sheets,
        spent: [],
        events: hit.events,
      });
      if (applied.applied || applied.reason === 'replayed') return 'done';
      if (applied.reason === 'turn_moved') return 'moved';
    }
    return 'unavailable';
  }

  return async (
    ctx: FlowContext,
    combat: State['combat'],
    board: LoadedBoard,
    tokenIds: readonly string[],
    when: TurnEdge,
  ): Promise<Hit> => {
    const kept = await effects.of(board.tokens.map(({ id }) => id));
    let outcome: Hit = 'none';
    for (const one of kept.filter(({ effect }) => effect.when === when)) {
      for (const tokenId of tokenIds) {
        const hit = await strike(ctx, combat, one, tokenId);
        if (hit === 'done') outcome = hit;
        else if (hit !== 'none') return hit;
      }
    }
    return outcome;
  };
}

export type LastingEffects = ReturnType<typeof createLastingEffects>;
