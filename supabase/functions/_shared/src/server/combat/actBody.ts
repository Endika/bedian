// Generated from src/server/combat/actBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, type AreaTemplate, MAX_AREA_FEET } from '../../domain/board/areaCells.ts';
import { MAX_SIDE } from '../../domain/board/GridMap.ts';
import { CLASS_FEATURES } from '../../domain/character/ClassFeatures.ts';
import { isPlainDamage } from '../../domain/dice/plainDamage.ts';
import {
  between,
  boolean,
  distinct,
  fields,
  isObject,
  literal,
  Mismatch,
  mapped,
  optional,
  orNone,
  type Parser,
  reader,
  string,
  tagged,
  that,
  where,
  whole,
} from '../../domain/shared/schema.ts';
import { type Body, uuid } from '../body.ts';

const MAX_NAME = 80;
const MAX_BONUS = 100;
export const MAX_TARGETS = 20;
export const MAX_DC = 100;
const MAX_HANDS = 100;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && SLUG.test(value);

const ACTION_IDS = ['dash', 'disengage', 'dodge', 'stand', 'other', ...CLASS_FEATURES] as const;

export const slug = that(isSlug);
export const plainDamage = where(string, isPlainDamage);
const cell = whole(0, MAX_SIDE - 1);
const economy = optional(literal('action', 'bonus', 'reaction'), 'action');
export type Economy = ReturnType<typeof economy>;

/** The name of an attack or an effect of the sheet or the stat block. */
export const shortName = where(string, (name) => name !== '' && [...name].length <= MAX_NAME);

/** An object with a single field, one of these. */
const oneField =
  <Spec extends Record<string, Parser<unknown>>>(
    spec: Spec,
  ): Parser<{ [Field in keyof Spec]: Record<Field, ReturnType<Spec[Field]>> }[keyof Spec]> =>
  (value) => {
    if (!isObject(value)) throw new Mismatch();
    const [field, ...others] = Object.keys(value) as [string];
    if (others.length > 0 || !Object.hasOwn(spec, field)) throw new Mismatch();
    return fields({ [field]: spec[field] as Parser<unknown> })(value) as never;
  };

/** An attack made up on the spot, for what the data do not hold: a spell, a trick. Only the game master may. */
const customAttack = fields({
  bonus: whole(-MAX_BONUS, MAX_BONUS),
  damage: plainDamage,
  damageTypeId: slug,
  range: literal('melee', 'ranged'),
});
export type CustomAttack = ReturnType<typeof customAttack>;

const attack = fields({
  kind: literal('attack'),
  targetId: uuid,
  source: oneField({ entry: shortName, weaponId: slug, custom: customAttack }),
  economy,
});
export type AttackAct = ReturnType<typeof attack>;

/** A saving throw made up on the spot; what happens on a failure is the damage, or the condition, or both. */
const customSave = where(
  fields({
    abilityId: literal('str', 'dex', 'con', 'int', 'wis', 'cha'),
    dc: whole(0, MAX_DC),
    damage: orNone(plainDamage),
    damageTypeId: orNone(slug),
    halfOnSuccess: optional(boolean, false),
    conditionId: orNone(slug),
  }),
  (save) => (save.damage === null) === (save.damageTypeId === null),
);

/** An area of a shape, on a cell, of a reach: only a cone and a line say which other cell they run towards. */
export const areaTemplate: Parser<AreaTemplate> = (value) => {
  const { shape, aim, ...place } = fields({
    shape: literal(...AREA_SHAPES),
    x: cell,
    y: cell,
    feet: whole(1, MAX_AREA_FEET),
    aim: optional(fields({ x: cell, y: cell })),
  })(value);
  if (shape === 'sphere' || shape === 'cube') {
    if (aim) throw new Mismatch();
    return { shape, ...place };
  }
  if (!aim || (aim.x === place.x && aim.y === place.y)) throw new Mismatch();
  return { shape, ...place, aim };
};

/** The game master asks several creatures for a saving throw against one effect. `area` only draws where it reaches: the targets are still named. */
const save = mapped(
  fields({
    kind: literal('save'),
    targetIds: distinct(between(1, MAX_TARGETS, uuid)),
    source: oneField({ entry: shortName, custom: customSave }),
    economy,
    area: optional(areaTemplate),
  }),
  ({ area: placed, ...read }) => ({ ...read, ...(placed && { area: placed }) }),
);
export type SaveAct = ReturnType<typeof save>;

const action = mapped(
  fields({
    kind: literal('action'),
    action: literal(...ACTION_IDS),
    economy: optional(literal('action', 'bonus'), 'action'),
    /** Whom a feature that touches somebody is for: the creature itself when it is left out. */
    targetId: optional(uuid),
    /** The hit points Lay on Hands gives; as many as the target lacks when it is left out. */
    amount: optional(whole(1, MAX_HANDS)),
  }),
  ({ targetId, amount, ...read }) => ({
    ...read,
    ...(targetId !== undefined && { targetId }),
    ...(amount !== undefined && { amount }),
  }),
);
export type ActionAct = ReturnType<typeof action>;

export type Act = AttackAct | SaveAct | ActionAct;

/**
 * What a creature of the turn does, and which creature. Who rolls, what the armour class is and what the hit does are
 * decided by the server; the request names only the attack and its target.
 */
export const parseActBody = reader(
  fields({
    campaignId: uuid,
    requestKey: uuid,
    tokenId: uuid,
    act: tagged<Act>('kind', { attack, save, action }),
  }),
);
export type ActBody = Body<typeof parseActBody>;
