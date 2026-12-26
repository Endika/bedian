import type { Monster } from '../../domain/rules/RuleProfile';
import { normalizeText } from '../compendium/normalize';
import { tongueOfCreature } from './creatureTongue';

/** The creature of the rules that goes by a name or an id, whatever its capitals and accents, and whether it can speak. */
export function creatureCalled(monsters: readonly Monster[], called: string) {
  const wanted = normalizeText(called.trim());
  const found = monsters.find(({ id, name }) => id === wanted || normalizeText(name) === wanted);
  return found
    ? { id: found.id, sizes: found.sizes, speaks: tongueOfCreature(found).speaks }
    : null;
}
