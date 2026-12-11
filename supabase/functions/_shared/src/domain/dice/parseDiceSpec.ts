// Generated from src/domain/dice/parseDiceSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  type Comparison,
  type ComparisonOperator,
  type DiceGroup,
  type DiceSpec,
  type DiceTerm,
  HIT_DIE_SIDES,
  MAX_CONSTANT,
  MAX_DICE,
  MAX_NOTATION_LENGTH,
  MAX_SIDES,
  MAX_TERMS,
  MIN_SIDES,
  type WeaponHit,
} from './DiceSpec.ts';
import { DiceSpecError } from './DiceSpecError.ts';

const TERM = /([+-]?)(?:(\d*)d(%|\d+)(?:k([hl])(\d+))?(?:\[([^\]]*)\])?|(\d+))/y;
const COMPARISON = /^(>=|<=|>|<|=)([+-]?\d+)$/;
const HIT_FACES = /^(\d(?:-\d)*)(?:\((\d)\))?$/;

/** Reads a notation such as `2d20kh1+5>=15` or `1d6[6-5-4(3)]`; throws a `DiceSpecError` if it does not fit. */
export function parseDiceSpec(notation: string): DiceSpec {
  if (notation.length > MAX_NOTATION_LENGTH) throw new DiceSpecError('too_long', notation);
  const text = notation.toLowerCase();
  const cut = text.search(/[<>=]/);
  const body = cut === -1 ? text : text.slice(0, cut);
  const comparison = cut === -1 ? null : parseComparison(text.slice(cut), notation);
  const terms = parseTerms(body, notation);
  if (terms.length > MAX_TERMS) throw new DiceSpecError('too_many_terms', notation);
  const groups = terms.filter((term): term is DiceGroup => term.kind === 'dice');
  if (groups.length === 0) throw new DiceSpecError('syntax', notation);
  const diceCount = groups.reduce((total, group) => total + group.count, 0);
  if (diceCount > MAX_DICE) throw new DiceSpecError('too_many_dice', notation);
  const hit = groups.find((group) => group.hit !== null);
  if (hit && (terms.length !== 1 || comparison !== null || hit.keep !== null || hit.count !== 1)) {
    throw new DiceSpecError('bad_hit_faces', notation);
  }
  return { terms, comparison };
}

function parseComparison(text: string, notation: string): Comparison {
  const match = COMPARISON.exec(text);
  if (!match) throw new DiceSpecError('syntax', notation);
  const target = Number(match[2]);
  if (Math.abs(target) > MAX_CONSTANT) throw new DiceSpecError('constant_out_of_range', notation);
  return { operator: match[1] as ComparisonOperator, target };
}

function parseTerms(body: string, notation: string): DiceTerm[] {
  const terms: DiceTerm[] = [];
  let position = 0;
  while (position < body.length) {
    TERM.lastIndex = position;
    const match = TERM.exec(body);
    if (!match || (position > 0 && match[1] === '')) throw new DiceSpecError('syntax', notation);
    position = TERM.lastIndex;
    const sign = match[1] === '-' ? -1 : 1;
    if (match[7] !== undefined) {
      // Adding 0 turns -0 into 0.
      const value = sign * Number(match[7]) + 0;
      if (Math.abs(value) > MAX_CONSTANT)
        throw new DiceSpecError('constant_out_of_range', notation);
      terms.push({ kind: 'constant', value });
      continue;
    }
    terms.push(parseGroup(match, sign, notation));
  }
  return terms;
}

function parseGroup(match: RegExpExecArray, sign: 1 | -1, notation: string): DiceGroup {
  const count = match[2] === '' ? 1 : Number(match[2]);
  const sides = match[3] === '%' ? 100 : Number(match[3]);
  if (count === 0) throw new DiceSpecError('no_dice', notation);
  if (sides < MIN_SIDES || sides > MAX_SIDES) throw new DiceSpecError('bad_sides', notation);
  const keep =
    match[4] === undefined
      ? null
      : { mode: match[4] === 'h' ? ('high' as const) : ('low' as const), count: Number(match[5]) };
  if (keep && (keep.count < 1 || keep.count > count)) throw new DiceSpecError('bad_keep', notation);
  const hit = match[6] === undefined ? null : parseHitFaces(match[6], sides, notation);
  return { kind: 'dice', sign, count, sides, keep, hit };
}

function parseHitFaces(text: string, sides: number, notation: string): WeaponHit {
  const match = HIT_FACES.exec(text);
  if (!match || sides !== HIT_DIE_SIDES) throw new DiceSpecError('bad_hit_faces', notation);
  const faces = (match[1] as string).split('-').map(Number);
  const slowTargetFace = match[2] === undefined ? null : Number(match[2]);
  const all = slowTargetFace === null ? faces : [...faces, slowTargetFace];
  const inRange = all.every((face) => face >= 1 && face <= HIT_DIE_SIDES);
  if (!inRange || new Set(all).size !== all.length) {
    throw new DiceSpecError('bad_hit_faces', notation);
  }
  return { faces, slowTargetFace };
}
