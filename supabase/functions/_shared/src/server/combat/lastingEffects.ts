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
import type { CombatRoller } from './combatRoller.ts';
import type { CombatStore, Fighters } from './ports.ts';
import { resolveSaves } from './saveResolution.ts';
import { isUp } from './standing.ts';
import type { FlowContext, FlowFailure, State } from './turnFlow.ts';
import { idsFromKey } from './uuidFromKey.ts';

/** The farthest an effect reaches around its caster or beyond its area, in feet. */
const MAX_REACH_FEET = 60;

/** When a turn is hit by an effect that lasts: as it begins or as it ends. */
export type TurnEdge = 'start' | 'end';

/** Whom an effect reaches: some creatures by name, those in an area or this near to it, or those this near to its caster. */
type Reach =
  | { targetIds: readonly string[] }
  | { area: AreaTemplate; beyondFeet: number }
  | { aroundFeet: number };

/** What a spell that is kept up does, turn after turn, to whoever begins or ends a turn within its reach. */
export type LastingEffect = {
  /** What it is called in the record. */
  name: string;
  when: TurnEdge;
  /** The save it asks for; null for one that hurts with none. */
  save: { abilityId: 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'; dc: number } | null;
  damage: { dice: string; damageTypeId: string } | null;
  halfOnSuccess: boolean;
  /** The condition a failure gives. */
  conditionId: string | null;
  reach: Reach;
  /** Whom it never touches. */
  spares: readonly string[];
};

/** An effect with the token of the creature that keeps it up. */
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
    when: literal('start', 'end'),
    save: nullable(
      fields({
        abilityId: literal('str', 'dex', 'con', 'int', 'wis', 'cha'),
        dc: whole(0, MAX_DC),
      }),
    ),
    damage: nullable(fields({ dice: plainDamage, damageTypeId: slug })),
    halfOnSuccess: boolean,
    conditionId: nullable(slug),
    reach,
    spares: list(uuid),
  }),
  ({ damage, conditionId }) => damage !== null || conditionId !== null,
);

/** An effect as it is sent or stored, or null when it is not one. */
export const readLastingEffect = reader(lastingEffect);

export type LastingStore = {
  /** What the creatures of a board keep up. */
  of(tokenIds: readonly string[]): Promise<KeptEffect[]>;
  /** Leaves `effect` as the one its caster keeps up, in place of the one before; says whether it concentrates on a spell. */
  keep(kept: KeptEffect): Promise<boolean>;
};

/** Whether an effect reaches a creature where it stands now. */
export function reaches(
  map: GridMap,
  { reach: whom, spares }: LastingEffect,
  caster: BoardToken,
  token: BoardToken,
): boolean {
  if (spares.includes(token.id)) return false;
  if ('targetIds' in whom) return whom.targetIds.includes(token.id);
  if ('aroundFeet' in whom) {
    return token.id !== caster.id && distanceFeet(map, caster, token) <= whom.aroundFeet;
  }
  return areaCells(whom.area, map).some(
    (code) => distanceFeet(map, { ...cellOfCode(code), size: 1 }, token) <= whom.beyondFeet,
  );
}

export type LastingDeps = {
  store: BoardReader;
  combats: CombatStore;
  fighters: Fighters;
  roller: CombatRoller;
  sha256: Sha256;
  effects: Pick<LastingStore, 'of'>;
};

/** For an effect that asks for no save: nobody rolls, so its ability is never looked at. */
const NO_SAVE = { abilityId: 'con', dc: null } as const;

/** The most an effect is tried again when the board moved under it. */
const ATTEMPTS = 2;

type Hit = 'none' | 'done' | 'moved' | FlowFailure;

/**
 * What the spells that are kept up do as the turn of some creatures begins or ends. Each is worked out on its own, on the
 * board as it is then, with keys that come from the combat, the round, the caster and the creature and not from the
 * request, so a turn that is passed again never hurts twice.
 */
export function createLastingEffects(deps: LastingDeps) {
  const { store, combats, fighters, roller, sha256, effects } = deps;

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
          roll: async (request) =>
            roller({
              ...request,
              campaignId: combat.campaignId,
              rollerId: ctx.campaign.ownerId,
              requestKey: await ids(),
            }),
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

  /** Whether anything was done to the creatures of the slot, or that the turn is no longer that one, or why it could not be. */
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
