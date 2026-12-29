// Generated from src/domain/board/plan/roomMaterial.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Material } from '../GridMap.ts';

/**
 * Those a whole room can be made of and still be walked through. Deep water, lava and
 * chasms are left to the editor.
 */
export const PLAN_MATERIALS = [
  'stone',
  'cobble',
  'dirt',
  'grass',
  'sand',
  'wood',
  'carpet',
  'cave',
  'mud',
  'ice',
  'snow',
  'shallow',
] as const satisfies readonly Material[];

export type PlanMaterial = (typeof PLAN_MATERIALS)[number];

/**
 * Matched word by word against the singular or plural; the first word that matches wins, so this
 * order only matters within one word.
 */
const BY_NAME: readonly (readonly [RegExp, PlanMaterial])[] = [
  [/\b(?:cueva|gruta|caverna|mina|tunel|galeria)(?:e?s)?\b/, 'cave'],
  [/\b(?:cienaga|pantano|cenagal|barrizal|marisma|fango)(?:e?s)?\b/, 'mud'],
  [/\b(?:glaciar|hielo|helad[oa])(?:e?s)?\b/, 'ice'],
  [/\b(?:nieve|nevad[oa]|ventisquero)(?:e?s)?\b/, 'snow'],
  [/\b(?:lago|estanque|charca|rio|arroyo|vado)(?:e?s)?\b/, 'shallow'],
  [/\b(?:bosque|claro|jardin|prado|pradera|huerto|selva)(?:e?s)?\b/, 'grass'],
  [/\b(?:playa|desierto|duna|arenal)(?:e?s)?\b/, 'sand'],
  [/\b(?:trono|alcoba|aposento)(?:e?s)?\b/, 'carpet'],
  [
    /\b(?:taberna|posada|biblioteca|dormitorio|cabana|camarote|cubierta|establo|granero|cocina|despensa)(?:e?s)?\b/,
    'wood',
  ],
  [/\b(?:patio|plaza|calle|mercado|puerto|muelle)(?:e?s)?\b/, 'cobble'],
  [/\b(?:camino|sendero|corral|granja|orilla|ribera)(?:e?s)?\b/, 'dirt'],
  [/\b(?:cripta|mazmorra|calabozo|sotano|bodega|torre|fortaleza)(?:e?s)?\b/, 'stone'],
];

const withoutAccents = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function materialForRoomName(name: string): PlanMaterial | null {
  for (const word of withoutAccents(name).split(' ')) {
    const found = BY_NAME.find(([pattern]) => pattern.test(word));
    if (found) return found[1];
  }
  return null;
}
