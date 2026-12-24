// Generated from src/domain/campaign/dossier/linkLegacyDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { MAX_LABEL_LENGTH } from '../../board/GridMap.ts';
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

const squash = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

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
  const asked = new Map<string, Omit<DossierFoe, 'monsterId'>>();
  for (const part of encounter.foes.split(FOE_SEPARATOR)) {
    const foe = parseFoePart(part);
    if (foe === null) continue;
    const monsterId = ids.get(squash(foe.name));
    if (!monsterId) continue;
    const before = asked.get(monsterId);
    const called = before?.name ?? foe.called?.slice(0, MAX_LABEL_LENGTH).trimEnd();
    asked.set(monsterId, {
      count: (before?.count ?? 0) + foe.count,
      ...(called === undefined ? {} : { name: called }),
    });
  }
  return [...asked]
    .filter(([, { count }]) => count <= MAX_FOE_COUNT)
    .slice(0, MAX_LINKED)
    .map(([monsterId, foe]) => ({ monsterId, ...foe }));
}

const hasLinks = (dossier: Dossier): boolean =>
  dossier.scenes.some(
    (scene) => scene.placeIds.length + scene.npcIds.length + scene.treasureIds.length > 0,
  ) ||
  dossier.places.some((place) => place.mapId !== null) ||
  dossier.encounters.some((item) => item.placeId !== null || item.foeList.length > 0);

/**
 * Gives each encounter the creatures its `foes` text names as the compendium does (case, accents and
 * punctuation do not count), a creature named twice with the sum of its counts, and the name of who it is when the text says so. What does not match
 * stays in the text, which is never touched.
 */
export function linkFoes(dossier: Dossier, creatures: readonly CreatureName[]): LinkedDossier {
  const ids = new Map(
    [...byKey(creatures, (creature) => squash(creature.name))].map(([name, creature]) => [
      name,
      creature?.id ?? null,
    ]),
  );
  const linked: string[] = [];
  const encounters = dossier.encounters.map((encounter, index) => {
    const foeList = foesOf(encounter, ids);
    if (foeList.length === 0) return encounter;
    linked.push(`encounters[${index}].foeList`);
    return { ...encounter, foeList };
  });
  const result = { ...dossier, encounters };
  const parsed = parseDossier(result);
  if (parsed.ok) return { dossier: result, linked, skipped: null };
  const skipped = parsed.issue.reason === 'too_big' ? 'too_big' : 'invalid';
  return { dossier, linked: [], skipped };
}

/**
 * Links the creatures of a dossier written before it had links: one that has none at all, since a
 * dossier with any is returned as it is and a link its owner took away does not come back.
 */
export const linkLegacyDossier = (
  dossier: Dossier,
  creatures: readonly CreatureName[],
): LinkedDossier =>
  hasLinks(dossier) ? { dossier, linked: [], skipped: null } : linkFoes(dossier, creatures);
