// Generated from src/domain/campaign/dossier/linkLegacyDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier, DossierEncounter, DossierFoe } from './Dossier.ts';
import { FOE_SEPARATOR, parseFoePart } from './foeText.ts';
import { MAX_FOE_COUNT, MAX_LINKED, parseDossier } from './parseDossier.ts';

/** The part of a compendium creature that is needed to find it by name. */
export type CreatureName = { id: string; name: string };

export type LinkedDossier = {
  dossier: Dossier;
  /** The paths of the links that were made. */
  linked: string[];
  /** Why a dossier that could be linked was returned as it was: it would not fit its limit, or it is not valid. */
  skipped: 'too_big' | 'invalid' | null;
};

const LEADING_ARTICLE = /^(?:el|la|los|las|un|una) /;

const squash = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

const placeKey = (text: string): string => squash(text).replace(LEADING_ARTICLE, '');

/** Each key to what it names, or to null when two things share it; a key that says nothing is left out. */
function byKey<T>(items: readonly T[], key: (item: T) => string): Map<string, T | null> {
  const found = new Map<string, T | null>();
  for (const item of items) {
    const name = key(item);
    if (name === '') continue;
    found.set(name, found.has(name) ? null : item);
  }
  return found;
}

function foesOf(encounter: DossierEncounter, ids: Map<string, string | null>): DossierFoe[] {
  const counts = new Map<string, number>();
  for (const part of encounter.foes.split(FOE_SEPARATOR)) {
    const foe = parseFoePart(part);
    if (foe === null) continue;
    const monsterId = ids.get(squash(foe.name));
    if (!monsterId) continue;
    counts.set(monsterId, (counts.get(monsterId) ?? 0) + foe.count);
  }
  return [...counts]
    .filter(([, count]) => count <= MAX_FOE_COUNT)
    .slice(0, MAX_LINKED)
    .map(([monsterId, count]) => ({ monsterId, count }));
}

const hasLinks = (dossier: Dossier): boolean =>
  dossier.scenes.some((scene) => scene.placeIds.length > 0) ||
  dossier.places.some((place) => place.mapId !== null) ||
  dossier.encounters.some((item) => item.placeId !== null || item.foeList.length > 0);

/**
 * Links a dossier written before it had links: one that has none at all, since a dossier with any
 * is returned as it is and a link its owner took away does not come back. An encounter gets the
 * place its `where` names alone (case, accents, punctuation and a leading article do not count) and
 * the creatures its `foes` text names as the compendium does, a creature named twice with the sum
 * of its counts. What does not match stays in the text, which is never touched. Linking twice is
 * linking once.
 */
export function linkLegacyDossier(
  dossier: Dossier,
  creatures: readonly CreatureName[],
): LinkedDossier {
  if (hasLinks(dossier)) return { dossier, linked: [], skipped: null };
  const places = byKey(dossier.places, (place) => placeKey(place.name));
  const ids = new Map(
    [...byKey(creatures, (creature) => squash(creature.name))].map(([name, creature]) => [
      name,
      creature?.id ?? null,
    ]),
  );
  const linked: string[] = [];
  const encounters = dossier.encounters.map((encounter, index) => {
    const path = `encounters[${index}]`;
    const next = { ...encounter };
    const place = places.get(placeKey(encounter.where));
    if (place) {
      next.placeId = place.id;
      linked.push(`${path}.placeId`);
    }
    const foeList = foesOf(encounter, ids);
    if (foeList.length > 0) {
      next.foeList = foeList;
      linked.push(`${path}.foeList`);
    }
    return next;
  });
  const result = { ...dossier, encounters };
  const parsed = parseDossier(result);
  if (parsed.ok) return { dossier: result, linked, skipped: null };
  const skipped = parsed.issue.reason === 'too_big' ? 'too_big' : 'invalid';
  return { dossier, linked: [], skipped };
}
