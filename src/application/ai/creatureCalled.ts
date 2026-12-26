import type { Monster } from '../../domain/rules/RuleProfile';
import { normalizeText } from '../compendium/normalize';
import { tongueOfCreature } from './creatureTongue';

/** Ignores capitals and accents. */
export function creatureCalled(monsters: readonly Monster[], called: string) {
  const wanted = normalizeText(called.trim());
  const found = monsters.find(({ id, name }) => id === wanted || normalizeText(name) === wanted);
  return found
    ? { id: found.id, sizes: found.sizes, speaks: tongueOfCreature(found).speaks }
    : null;
}
