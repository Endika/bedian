// Generated from src/server/combat/attackDice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AttackMode } from '../../domain/mechanics/CombatPolicy.ts';

const D20 = { advantage: '2d20kh1', disadvantage: '2d20kl1', normal: '1d20' } as const;

const signed = (value: number): string => `${value < 0 ? '-' : '+'}${Math.abs(value)}`;

/** The notation of an attack roll or a saving throw: a d20, two and the better, or two and the worse, plus what is added. */
export const attackSpec = (mode: AttackMode['mode'], modifier: number): string =>
  `${D20[mode]}${signed(modifier)}`;

/** Whether the damage is a number as it stands, such as the 1 of a bite that does 1 piercing, and rolls nothing. */
export const isFixed = (damage: string): boolean => /^\d+$/.test(damage);

/**
 * The dice of a damage roll on a critical hit: the dice are rolled twice over and what is added, which no die
 * gives, stays as it is. `2d6+3` becomes `4d6+3`.
 */
export const criticalDamage = (damage: string): string =>
  damage.replace(
    /(\d*)d(?=\d|%)/gi,
    (_, count: string) => `${(count === '' ? 1 : Number(count)) * 2}d`,
  );
