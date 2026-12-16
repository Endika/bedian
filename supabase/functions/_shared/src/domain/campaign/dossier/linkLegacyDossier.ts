// Generated from src/domain/campaign/dossier/linkLegacyDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier, DossierEncounter, DossierFoe } from './Dossier.ts';
import { FOE_SEPARATOR, parseFoePart } from './foeText.ts';
import { MAX_LINKED, parseDossier } from './parseDossier.ts';

/** The part of a compendium creature that is needed to find it by name. */
export type CreatureName = { id: string; name: string };

export type LinkedDossier = {
  dossier: Dossier;
  /** The paths of the links that were made. */
  linked: string[];
  /** The links were not kept because the dossier would no longer fit its limit. */
  tooBig: boolean;
};

const MAX_FOE_COUNT = 20;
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
  const list: DossierFoe[] = [];
  for (const part of encounter.foes.split(FOE_SEPARATOR)) {
    const foe = parseFoePart(part);
    if (foe === null || foe.count > MAX_FOE_COUNT) continue;
    const monsterId = ids.get(squash(foe.name));
    if (!monsterId) continue;
    if (list.some((listed) => listed.monsterId === monsterId)) continue;
    list.push({ monsterId, count: foe.count });
  }
  return list.slice(0, MAX_LINKED);
}

/**
 * Links a dossier written before it had links: an encounter whose `where` is, once case, accents,
 * punctuation and a leading article are ignored, the name of one place only, and the creatures its
 * `foes` text names as the compendium does. What does not match stays in the text, which is never
 * touched, and a link that is already there is never replaced. Linking twice is linking once.
 */
export function linkLegacyDossier(
  dossier: Dossier,
  creatures: readonly CreatureName[],
): LinkedDossier {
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
    if (encounter.placeId === null && place) {
      next.placeId = place.id;
      linked.push(`${path}.placeId`);
    }
    const foeList = encounter.foeList.length === 0 ? foesOf(encounter, ids) : [];
    if (foeList.length > 0) {
      next.foeList = foeList;
      linked.push(`${path}.foeList`);
    }
    return next;
  });
  const result = { ...dossier, encounters };
  return parseDossier(result).ok
    ? { dossier: result, linked, tooBig: false }
    : { dossier, linked: [], tooBig: true };
}
