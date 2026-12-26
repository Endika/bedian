// Generated from src/domain/campaign/dossier/Dossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** The group does not know it. Ids are UUIDs made by the client. */
export type DossierScene = {
  id: string;
  title: string;
  summary: string;
  placeIds: readonly string[];
  npcIds: readonly string[];
  treasureIds: readonly string[];
};
export type DossierPlace = {
  id: string;
  name: string;
  description: string;
  secret: string;
  mapId: string | null;
};
export type DossierNpc = {
  id: string;
  name: string;
  role: string;
  personality: string;
  goal: string;
  secret: string;
  portrait?: string;
};
/**
 * A compendium creature. `name` is what the board calls it when its own name would give the story
 * away.
 */
export type DossierFoe = { monsterId: string; count: number; name?: string };
export type DossierEncounter = {
  id: string;
  title: string;
  foes: string;
  notes: string;
  placeId: string | null;
  foeList: readonly DossierFoe[];
};
export type DossierTreasure = {
  id: string;
  name: string;
  where: string;
  notes: string;
};
export type DossierSecret = { id: string; text: string; revealWhen: string };

export type Dossier = {
  title: string;
  premise: string;
  /** The one thing the players are told. */
  hook: string;
  scenes: readonly DossierScene[];
  places: readonly DossierPlace[];
  npcs: readonly DossierNpc[];
  encounters: readonly DossierEncounter[];
  treasures: readonly DossierTreasure[];
  secrets: readonly DossierSecret[];
};
