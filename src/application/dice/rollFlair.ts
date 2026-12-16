import { mainDie } from './dieScene';
import type { RolledDieMessage } from './RollMessage';

export type RollFlair = 'critical' | 'fumble';

export const FLAIR_LABELS: Readonly<Record<RollFlair, string>> = {
  critical: '¡Crítico!',
  fumble: '¡Pifia!',
};

const D20 = 20;

/** A natural 20 or 1 on the die that counts of a d20; no other die, and no other face, has one. */
export function rollFlair(dice: readonly RolledDieMessage[]): RollFlair | null {
  const main = mainDie(dice);
  if (main?.sides !== D20) return null;
  if (main.value === D20) return 'critical';
  return main.value === 1 ? 'fumble' : null;
}
