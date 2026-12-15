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

/** The scripts of a category (every one with none) whose name or description has every word of the query. */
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
