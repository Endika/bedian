// Generated from src/application/ai/creatureCalled.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Monster } from '../../domain/rules/RuleProfile.ts';
import { normalizeText } from '../compendium/normalize.ts';
import { tongueOfCreature } from './creatureTongue.ts';

/** The creature of the rules that goes by a name or an id, whatever its capitals and accents, and whether it can speak. */
export function creatureCalled(monsters: readonly Monster[], called: string) {
  const wanted = normalizeText(called.trim());
  const found = monsters.find(({ id, name }) => id === wanted || normalizeText(name) === wanted);
  return found
    ? { id: found.id, sizes: found.sizes, speaks: tongueOfCreature(found).speaks }
    : null;
}
