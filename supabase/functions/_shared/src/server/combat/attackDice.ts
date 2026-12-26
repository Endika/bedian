// Generated from src/server/combat/attackDice.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AttackMode } from '../../domain/mechanics/CombatPolicy.ts';
import type { RollDice } from './combatRoller.ts';
import type { Fighter } from './ports.ts';

const D20 = { advantage: '2d20kh1', disadvantage: '2d20kl1', normal: '1d20' } as const;

const signed = (value: number): string => `${value < 0 ? '-' : '+'}${Math.abs(value)}`;

/** The notation of an attack roll or a saving throw: a d20, two and the better, or two and the worse, plus what is added. */
export const attackSpec = (mode: AttackMode['mode'], modifier: number): string =>
  `${D20[mode]}${signed(modifier)}`;

type D20Roll = Omit<Parameters<RollDice>[0], 'spec'> & {
  mode: AttackMode['mode'];
  modifier: number;
};

/**
 * Rolls the d20 of a creature. One that rolls its ones again does it once: with advantage a 1 means that both dice
 * showed it, and the only one it may roll again is what counts.
 */
export async function rollD20(
  roll: RollDice,
  { rerollsOnes = false }: Pick<Fighter, 'rerollsOnes'>,
  { mode, modifier, ...asked }: D20Roll,
): ReturnType<RollDice> {
  const first = await roll({ ...asked, spec: attackSpec(mode, modifier) });
  if (!rerollsOnes || !first.ok || first.roll.natural !== 1) return first;
  const again = mode === 'advantage' ? 'normal' : mode;
  return roll({ ...asked, spec: attackSpec(again, modifier) });
}

/**
 * The dice of a damage roll on a critical hit: the dice are rolled twice over and what is added, which no die
 * gives, stays as it is. `2d6+3` becomes `4d6+3`.
 */
export const criticalDamage = (damage: string): string =>
  damage.replace(
    /(\d*)d(?=\d|%)/gi,
    (_, count: string) => `${(count === '' ? 1 : Number(count)) * 2}d`,
  );
