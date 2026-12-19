// Generated from src/server/combat/actBody.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { DiceSpec } from '../../domain/dice/DiceSpec.ts';
import { parseDiceSpec } from '../../domain/dice/parseDiceSpec.ts';
import { isUuid } from '../ids.ts';
import { isRecord } from '../record.ts';
import { isFixed } from './attackDice.ts';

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

export type Act = AttackAct;

export type ActBody = {
  campaignId: string;
  requestKey: string;
  tokenId: string;
  act: Act;
};

const MAX_NAME = 80;
const MAX_DAMAGE = 40;
const MAX_BONUS = 100;
const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const ECONOMIES: readonly Economy[] = ['action', 'bonus', 'reaction'];

const isName = (value: unknown): value is string =>
  typeof value === 'string' && value.length >= 1 && [...value].length <= MAX_NAME;

const isSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 60 && SLUG.test(value);

const diceOf = (value: string): DiceSpec | null => {
  try {
    return parseDiceSpec(value);
  } catch {
    return null;
  }
};

/** Plain dice such as `2d6+3` that parse, or a number: no comparison, no keeping and no hit faces. */
function isDamage(value: unknown): value is string {
  if (typeof value !== 'string' || value.length > MAX_DAMAGE) return false;
  if (isFixed(value)) return true;
  const spec = diceOf(value);
  return (
    spec !== null &&
    spec.comparison === null &&
    spec.terms.every(
      (term) => term.kind === 'constant' || (term.keep === null && term.hit === null),
    )
  );
}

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
  if ('custom' in value && isRecord(value.custom)) {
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
  const read = act.kind === 'attack' ? parseAttack(act) : null;
  if (!read) return null;
  return {
    campaignId: campaignId.toLowerCase(),
    requestKey: requestKey.toLowerCase(),
    tokenId: tokenId.toLowerCase(),
    act: read,
  };
}
