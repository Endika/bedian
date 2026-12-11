// Generated from src/domain/dice/DiceSpec.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export const MAX_DICE = 100;
export const MIN_SIDES = 2;
export const MAX_SIDES = 1000;
export const MAX_TERMS = 10;
export const MAX_CONSTANT = 1000;
export const MAX_NOTATION_LENGTH = 64;
export const HIT_DIE_SIDES = 6;

/** The faces of a d6 on which a house weapon hits, and the extra face that hits only a slow target. */
export type WeaponHit = {
  faces: readonly number[];
  slowTargetFace: number | null;
};

export type KeepRule = { mode: 'high' | 'low'; count: number };

export type DiceGroup = {
  kind: 'dice';
  sign: 1 | -1;
  count: number;
  sides: number;
  keep: KeepRule | null;
  hit: WeaponHit | null;
};

export type ConstantTerm = { kind: 'constant'; value: number };

export type DiceTerm = DiceGroup | ConstantTerm;

export type ComparisonOperator = '>=' | '<=' | '>' | '<' | '=';

export type Comparison = { operator: ComparisonOperator; target: number };

export type DiceSpec = {
  terms: readonly DiceTerm[];
  comparison: Comparison | null;
};
