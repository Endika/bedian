// Generated from src/domain/campaign/dossier/fillDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Dossier, DossierEncounter, DossierNpc, DossierScene } from './Dossier.ts';
import { DOSSIER_SECTIONS } from './parseDossier.ts';

type SectionName = keyof typeof DOSSIER_SECTIONS;
type Item = { id: string };

export type FilledDossier = {
  dossier: Dossier;
  /** How many items were new. */
  added: number;
  /** How many new items were left out because their section was full. */
  left: number;
};

const orIfBlank = (written: string, proposed: string): string =>
  written.trim() === '' ? proposed : written;

const orIfEmpty = <T>(chosen: readonly T[], proposed: readonly T[]): readonly T[] =>
  chosen.length === 0 ? proposed : chosen;

/** The item with its blank texts taken from the proposed one. */
function withTexts<T extends Item>(section: SectionName, item: T, proposed: T): T {
  const texts = Object.keys(DOSSIER_SECTIONS[section].fields).map((field) => {
    const key = field as keyof T;
    return [field, orIfBlank(item[key] as string, proposed[key] as string)];
  });
  return { ...item, ...Object.fromEntries(texts) };
}

const withLists = (scene: DossierScene, proposed: DossierScene): DossierScene => ({
  ...withTexts('scenes', scene, proposed),
  placeIds: orIfEmpty(scene.placeIds, proposed.placeIds),
  npcIds: orIfEmpty(scene.npcIds, proposed.npcIds),
  treasureIds: orIfEmpty(scene.treasureIds, proposed.treasureIds),
});

const withFace = (npc: DossierNpc, proposed: DossierNpc): DossierNpc => {
  const portrait = npc.portrait ?? proposed.portrait;
  return { ...withTexts('npcs', npc, proposed), ...(portrait && { portrait }) };
};

/** The creatures are one thing, told as a text or as a list: with either, neither is proposed. */
const withPlace = (encounter: DossierEncounter, proposed: DossierEncounter): DossierEncounter => {
  const { foes, foeList } =
    encounter.foes.trim() === '' && encounter.foeList.length === 0 ? proposed : encounter;
  return {
    ...withTexts('encounters', encounter, proposed),
    foes,
    foeList,
    placeId: encounter.placeId ?? proposed.placeId,
  };
};

/**
 * Completes a dossier with a proposal, by the ids of its items: what is blank is taken from it, and
 * the items it does not have go after its own. What is written or linked is never changed, whatever
 * the proposal says, and the map of a place is never proposed.
 */
export function fillDossier(current: Dossier, proposal: Dossier): FilledDossier {
  let added = 0;
  let left = 0;
  const fill = <T extends Item>(
    section: SectionName,
    mine: readonly T[],
    theirs: readonly T[],
    merge: (item: T, proposed: T) => T = (item, proposed) => withTexts(section, item, proposed),
  ): readonly T[] => {
    const known = new Set(mine.map((item) => item.id));
    const fresh = theirs.filter((item) => !known.has(item.id));
    const taken = fresh.slice(0, DOSSIER_SECTIONS[section].max - mine.length);
    added += taken.length;
    left += fresh.length - taken.length;
    return [
      ...mine.map((item) => {
        const proposed = theirs.find((candidate) => candidate.id === item.id);
        return proposed ? merge(item, proposed) : item;
      }),
      ...taken,
    ];
  };
  const dossier: Dossier = {
    title: orIfBlank(current.title, proposal.title),
    premise: orIfBlank(current.premise, proposal.premise),
    hook: orIfBlank(current.hook, proposal.hook),
    scenes: fill('scenes', current.scenes, proposal.scenes, withLists),
    places: fill('places', current.places, proposal.places),
    npcs: fill('npcs', current.npcs, proposal.npcs, withFace),
    encounters: fill('encounters', current.encounters, proposal.encounters, withPlace),
    treasures: fill('treasures', current.treasures, proposal.treasures),
    secrets: fill('secrets', current.secrets, proposal.secrets),
  };
  return { dossier, added, left };
}
