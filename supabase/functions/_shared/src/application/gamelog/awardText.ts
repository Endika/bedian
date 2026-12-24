// Generated from src/application/gamelog/awardText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AwardLine } from '../../domain/gamelog/award.ts';
import { plural } from '../shared/plural.ts';

export type AwardContent = AwardLine & { readonly who: readonly string[] };

const together = new Intl.ListFormat('es', { type: 'conjunction' });

/** What the table reads when somebody gets something of the game or gives it up. */
export function awardText({ who, of, what, amount }: AwardContent): string {
  const names = together.format(who);
  const many = Math.abs(amount);
  const say = (one: string, several: string) => `${names} ${plural(who.length, one, several)}`;
  if (of === 'xp') return `${say('gana', 'ganan')} ${many} PX.`;
  if (of === 'coins') {
    return `${amount > 0 ? say('recibe', 'reciben') : say('paga', 'pagan')} ${many} ${what}.`;
  }
  const thing = many === 1 ? what : `${what} (×${many})`;
  return `${amount > 0 ? say('recibe', 'reciben') : say('ya no lleva', 'ya no llevan')}: ${thing}.`;
}
