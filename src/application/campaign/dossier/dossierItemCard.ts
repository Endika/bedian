import type { Dossier } from '../../../domain/campaign/dossier/Dossier';
import { CAST_FIELDS, type CastSection, type ItemSection } from './dossierEditor';
import type { ItemStatus } from './dossierStatus';
import { type StateBadge, stateBadge } from './dossierSummaryMessages';

const MAX_SNIPPET = 60;

/** The state of one item as a badge: what it lacks comes before what only deserves a look. */
export function itemBadge(status: ItemStatus): StateBadge {
  const problems = status.problems.length;
  const warnings = status.warnings.length;
  const state = problems > 0 ? 'missing' : warnings > 0 ? 'warnings' : 'complete';
  return stateBadge(state, { problems, warnings });
}

const snippet = (text: string, empty: string): string => {
  const clean = text.trim().replace(/\s+/g, ' ');
  if (clean === '') return empty;
  return clean.length > MAX_SNIPPET ? `${clean.slice(0, MAX_SNIPPET - 1)}…` : clean;
};

const yesNo = (value: boolean): string => (value ? 'sí' : 'no');

const placeName = (name: string): string => snippet(name, 'sin nombre');

export type PlaceUse = { section: 'scenes' | 'encounters'; id: string; label: string };

/** The scenes and encounters that happen in a place, in the order of the dossier. */
export function placeUses(dossier: Dossier, placeId: string): PlaceUse[] {
  return [
    ...dossier.scenes.flatMap((scene, index) =>
      scene.placeIds.includes(placeId)
        ? [{ section: 'scenes' as const, id: scene.id, label: `Escena ${index + 1}` }]
        : [],
    ),
    ...dossier.encounters.flatMap((encounter, index) =>
      encounter.placeId === placeId
        ? [{ section: 'encounters' as const, id: encounter.id, label: `Encuentro ${index + 1}` }]
        : [],
    ),
  ];
}

/** Where a place is used, as «Escena 1, Encuentro 2», or that it is not used. */
function usedIn(dossier: Dossier, placeId: string): string {
  const uses = placeUses(dossier, placeId);
  return uses.length > 0 ? `Aparece en: ${uses.map((use) => use.label).join(', ')}` : 'Sin uso';
}

/** The scenes where a person or a treasure appears, after its own line, or nothing when there are none. */
function castMeta(dossier: Dossier, section: CastSection, id: string): string {
  const scenes = dossier.scenes.flatMap((scene, index) =>
    scene[CAST_FIELDS[section]].includes(id) ? [`Escena ${index + 1}`] : [],
  );
  return scenes.length > 0 ? ` · Aparece en: ${scenes.join(', ')}` : '';
}

const SECTION_META: {
  [S in ItemSection]: (dossier: Dossier, item: Dossier[S][number]) => string;
} = {
  scenes: (dossier, scene) => {
    const linked = dossier.places.filter((place) => scene.placeIds.includes(place.id));
    const where =
      linked.length > 0 ? linked.map((place) => placeName(place.name)).join(', ') : 'ninguno';
    const sceneIds: ReadonlySet<string | null> = new Set(scene.placeIds);
    const encounters = dossier.encounters.filter((encounter) =>
      sceneIds.has(encounter.placeId),
    ).length;
    return `Lugar: ${where} · Mapa: ${yesNo(linked.some((place) => place.mapId !== null))} · Encuentros: ${encounters}`;
  },
  places: (dossier, place) => `Mapa: ${yesNo(place.mapId !== null)} · ${usedIn(dossier, place.id)}`,
  npcs: (dossier, npc) => `${snippet(npc.role, 'Sin papel')}${castMeta(dossier, 'npcs', npc.id)}`,
  encounters: (dossier, encounter) => {
    const place = dossier.places.find((candidate) => candidate.id === encounter.placeId);
    return `Lugar: ${place ? placeName(place.name) : 'ninguno'}`;
  },
  treasures: (dossier, treasure) =>
    `${snippet(treasure.where, 'Sin ubicación')}${castMeta(dossier, 'treasures', treasure.id)}`,
  secrets: (_, secret) => snippet(secret.revealWhen, 'Sin momento de revelación'),
};

/** The short line under the name of every item card of a section, in the order of the section. */
export function itemMetas(dossier: Dossier, section: ItemSection): string[] {
  const meta = SECTION_META[section] as (dossier: Dossier, item: unknown) => string;
  return dossier[section].map((item) => meta(dossier, item));
}
