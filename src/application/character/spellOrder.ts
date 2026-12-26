import type { Spell } from '../../domain/rules/RuleProfile';
import { isHarmful } from './castSpell';

const heals = ({ description }: Pick<Spell, 'description'>): boolean =>
  /recupera[^.]*puntos de golpe/i.test(description);

const inTurns = <T>(lists: readonly (readonly T[])[]): T[] =>
  Array.from({ length: Math.max(...lists.map(({ length }) => length)) }, (_, at) =>
    lists.flatMap((list) => list.slice(at, at + 1)),
  ).flat();

/**
 * For a character nobody chooses for: highest level first; within a level alternates harm, heal and
 * other.
 */
export function spellOrder(spells: readonly Spell[]): string[] {
  const levels = [...new Set(spells.map(({ level }) => level))].sort((a, b) => b - a);
  return levels.flatMap((level) => {
    const own = spells.filter((spell) => spell.level === level);
    const harmful = own.filter(isHarmful);
    const healing = own.filter((spell) => !isHarmful(spell) && heals(spell));
    const others = own.filter((spell) => !isHarmful(spell) && !heals(spell));
    return inTurns([harmful, healing, others]).map(({ id }) => id);
  });
}
