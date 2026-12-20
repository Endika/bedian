// Generated from src/server/combat/actBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AREA_SHAPES, type AreaTemplate, MAX_AREA_FEET } from '../../domain/board/areaCells.ts';
import { MAX_SIDE } from '../../domain/board/GridMap.ts';
import { isPlainDamage } from '../../domain/dice/plainDamage.ts';
import type { AbilityId } from '../../domain/rules/RuleProfile.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';

export type Economy = 'action' | 'bonus' | 'reaction';

/** An attack made up on the spot, for what the data do not hold: a spell, a trick. Only the game master may. */
export type CustomAttack = {
  bonus: number;
  damage: string;
  damageTypeId: string;
  range: 'melee' | 'ranged';
};

export type AttackSource = { entry: string } | { weaponId: string } | { custom: CustomAttack };

export type AttackAct = {
  kind: 'attack';
  targetId: string;
  source: AttackSource;
  economy: Economy;
};

/** A saving throw made up on the spot; what happens on a failure is the damage, or the condition, or both. */
export type CustomSave = {
  abilityId: AbilityId;
  dc: number;
  damage: string | null;
  damageTypeId: string | null;
  halfOnSuccess: boolean;
  conditionId: string | null;
};

export type SaveSource = { entry: string } | { custom: CustomSave };

/** The game master asks several creatures for a saving throw against one effect. `area` is where the effect reaches, which only draws it: the targets are still named. */
export type SaveAct = {
  kind: 'save';
  targetIds: string[];
  source: SaveSource;
  area?: AreaTemplate;
  economy: 'action' | 'bonus' | 'reaction';
};

export const ACTION_IDS = ['dash', 'disengage', 'dodge', 'stand'] as const;
export type ActionId = (typeof ACTION_IDS)[number];

export type ActionAct = { kind: 'action'; action: ActionId; economy: 'action' | 'bonus' };

export type Act = AttackAct | SaveAct | ActionAct;

export type ActBody = {
  campaignId: string;
  requestKey: string;
  tokenId: string;
  act: Act;
};

const MAX_NAME = 80;
const MAX_BONUS = 100;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ECONOMIES: readonly Economy[] = ['action', 'bonus', 'reaction'];
const ABILITIES: readonly unknown[] = ['str', 'dex', 'con', 'int', 'wis', 'cha'];
const MAX_TARGETS = 20;
const MAX_DC = 100;

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && [...value].length <= MAX_NAME;

export const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && SLUG.test(value);

const isDamage = (value: unknown): value is string =>
  typeof value === 'string' && isPlainDamage(value);

const isBonus = (value: unknown): value is number =>
  Number.isInteger(value) && Math.abs(value as number) <= MAX_BONUS;

function parseCustom(value: Record<string, unknown>): CustomAttack | null {
  const { bonus, damage, damageTypeId, range } = value;
  if (
    !isBonus(bonus) ||
    !isDamage(damage) ||
    !isSlug(damageTypeId) ||
    (range !== 'melee' && range !== 'ranged')
  ) {
    return null;
  }
  return { bonus, damage, damageTypeId, range };
}

function parseSource(value: unknown): AttackSource | null {
  if (!isRecord(value) || Object.keys(value).length !== 1) return null;
  if ('entry' in value) return isName(value.entry) ? { entry: value.entry } : null;
  if ('weaponId' in value) return isSlug(value.weaponId) ? { weaponId: value.weaponId } : null;
  if (isRecord(value.custom)) {
    const custom = parseCustom(value.custom);
    return custom && { custom };
  }
  return null;
}

function parseAttack(act: Record<string, unknown>): AttackAct | null {
  const { targetId, source, economy } = act;
  const read = parseSource(source);
  const chosen = economy === undefined ? 'action' : ECONOMIES.find((one) => one === economy);
  if (!isUuid(targetId) || !read || !chosen) return null;
  return { kind: 'attack', targetId: targetId.toLowerCase(), source: read, economy: chosen };
}

function parseCustomSave(value: Record<string, unknown>): CustomSave | null {
  const { abilityId, dc, damage = null, damageTypeId = null, halfOnSuccess = false } = value;
  const { conditionId = null } = value;
  const damaged = damage !== null || damageTypeId !== null;
  if (
    !ABILITIES.includes(abilityId) ||
    !Number.isInteger(dc) ||
    (dc as number) < 0 ||
    (dc as number) > MAX_DC ||
    typeof halfOnSuccess !== 'boolean' ||
    (damaged && (!isDamage(damage) || !isSlug(damageTypeId))) ||
    (conditionId !== null && !isSlug(conditionId))
  ) {
    return null;
  }
  return {
    abilityId: abilityId as AbilityId,
    dc: dc as number,
    damage: damage as string | null,
    damageTypeId: damageTypeId as string | null,
    halfOnSuccess,
    conditionId: conditionId as string | null,
  };
}

function parseSaveSource(value: unknown): SaveSource | null {
  if (!isRecord(value) || Object.keys(value).length !== 1) return null;
  if ('entry' in value) return isName(value.entry) ? { entry: value.entry } : null;
  if (isRecord(value.custom)) {
    const custom = parseCustomSave(value.custom);
    return custom && { custom };
  }
  return null;
}

const isCell = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < MAX_SIDE;

const isFeet = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 1 && (value as number) <= MAX_AREA_FEET;

/** An area of a shape, on a cell, of a reach: a cone and a line also say which other cell they run towards, a sphere and a cube do not. */
function parseArea(value: unknown): AreaTemplate | null {
  if (!isRecord(value)) return null;
  const { shape, x, y, feet, aim } = value;
  const shaped = AREA_SHAPES.find((one) => one === shape);
  if (!shaped || !isCell(x) || !isCell(y) || !isFeet(feet)) return null;
  if (shaped === 'sphere' || shaped === 'cube') {
    return aim === undefined ? { shape: shaped, x, y, feet } : null;
  }
  if (!isRecord(aim) || !isCell(aim.x) || !isCell(aim.y) || (aim.x === x && aim.y === y)) {
    return null;
  }
  return { shape: shaped, x, y, feet, aim: { x: aim.x, y: aim.y } };
}

function parseSave(act: Record<string, unknown>): SaveAct | null {
  const { targetIds, source, economy, area } = act;
  const read = parseSaveSource(source);
  const placed = area === undefined ? undefined : parseArea(area);
  const chosen = economy === undefined ? 'action' : ECONOMIES.find((one) => one === economy);
  if (
    !read ||
    !chosen ||
    placed === null ||
    !Array.isArray(targetIds) ||
    targetIds.length < 1 ||
    targetIds.length > MAX_TARGETS ||
    !targetIds.every(isUuid)
  ) {
    return null;
  }
  const unique = [...new Set((targetIds as string[]).map((id) => id.toLowerCase()))];
  return unique.length === targetIds.length
    ? {
        kind: 'save',
        targetIds: unique,
        source: read,
        economy: chosen,
        ...(placed && { area: placed }),
      }
    : null;
}

function parseAction(act: Record<string, unknown>): ActionAct | null {
  const { action, economy } = act;
  const chosen = ACTION_IDS.find((one) => one === action);
  const spent = economy === undefined ? 'action' : economy;
  if (!chosen || (spent !== 'action' && spent !== 'bonus')) return null;
  return { kind: 'action', action: chosen, economy: spent };
}

/**
 * Reads the body of an act request, or returns null: what a creature of the turn does, and which creature. Who
 * rolls, what the armour class is and what the hit does are decided by the server; the request names only the
 * attack and its target.
 */
export function parseActBody(body: unknown): ActBody | null {
  if (!isRecord(body)) return null;
  const { campaignId, requestKey, tokenId, act } = body;
  if (!isUuid(campaignId) || !isUuid(requestKey) || !isUuid(tokenId) || !isRecord(act)) {
    return null;
  }
  const read =
    act.kind === 'attack'
      ? parseAttack(act)
      : act.kind === 'save'
        ? parseSave(act)
        : act.kind === 'action'
          ? parseAction(act)
          : null;
  if (!read) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    tokenId: tokenId.toLowerCase(),
    act: read,
  };
}
