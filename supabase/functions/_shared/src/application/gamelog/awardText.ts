// Generated from src/application/gamelog/awardText.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AwardLine } from '../../domain/gamelog/award.ts';
import { andList } from '../shared/lists.ts';
import { plural } from '../shared/plural.ts';

export type AwardContent = AwardLine & { readonly who: readonly string[] };

/** What the table reads when somebody gets something of the game or gives it up. */
export function awardText({ who, of, what, amount }: AwardContent): string {
  const names = andList(who);
  const many = Math.abs(amount);
  // Stryker disable next-line EqualityOperator: equivalent, an award is never of zero
  const gets = amount > 0;
  const say = (one: string, several: string) => `${names} ${plural(who.length, one, several)}`;
  if (of === 'xp') return `${say('gana', 'ganan')} ${many} PX.`;
  if (of === 'spell') return `${names} lanza ${what} con un espacio de nivel ${many}.`;
  if (of === 'free-spell') return `${names} lanza ${what} sin gastar un espacio.`;
  if (of === 'slots') return `${names} recupera parte de su magia con ${what}.`;
  if (of === 'sorcery') {
    return `${names} ${gets ? 'gana' : 'gasta'} ${many} ${plural(many, 'punto', 'puntos')} de hechicería: ${what}.`;
  }
  if (of === 'coins') {
    return `${gets ? say('recibe', 'reciben') : say('paga', 'pagan')} ${many} ${what}.`;
  }
  const thing = many === 1 ? what : `${what} (×${many})`;
  return `${gets ? say('recibe', 'reciben') : say('ya no lleva', 'ya no llevan')}: ${thing}.`;
}
