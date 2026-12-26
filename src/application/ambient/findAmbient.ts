import type { AmbientCategory, AmbientScript } from '../../domain/ambient/AmbientScript';
import { matchesTokens, normalizeText, searchTokens } from '../compendium/normalize';

export const AMBIENT_CATEGORY_LABELS: Readonly<Record<AmbientCategory, string>> = {
  ciudad: 'Ciudad',
  taberna: 'Taberna',
  camino: 'Camino',
  mazmorra: 'Mazmorra',
  naturaleza: 'Naturaleza',
  templo: 'Templo',
};

/** No category means all; every word of the query must match. */
export function findAmbient(
  scripts: readonly AmbientScript[],
  category: AmbientCategory | null,
  query: string,
): AmbientScript[] {
  const words = searchTokens(query);
  return scripts.filter(
    (script) =>
      (category === null || script.category === category) &&
      matchesTokens(normalizeText(`${script.name} ${script.description}`), words),
  );
}
