// Generated from src/domain/campaign/dossier/Dossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What the game master knows about a campaign and the group does not. The ids are UUIDs made by the client. */
export type DossierScene = {
  id: string;
  title: string;
  summary: string;
  /** The places of this dossier where the scene happens. */
  placeIds: readonly string[];
  /** The people and the treasures of this dossier that appear in it. */
  npcIds: readonly string[];
  treasureIds: readonly string[];
};
export type DossierPlace = {
  id: string;
  name: string;
  description: string;
  secret: string;
  /** The map of the game master's library that shows the place. */
  mapId: string | null;
};
export type DossierNpc = {
  id: string;
  name: string;
  role: string;
  personality: string;
  goal: string;
  secret: string;
  /** The stock portrait of a person they wear on the board; without one, the board shows an initial. */
  portrait?: string;
};
/**
 * A creature of the compendium, by its id, and how many of it. `name` is what the board calls it when its own name
 * would give the story away.
 */
export type DossierFoe = { monsterId: string; count: number; name?: string };
export type DossierEncounter = {
  id: string;
  title: string;
  /** Free text, kept next to `foeList`. */
  foes: string;
  notes: string;
  /** The place of this dossier where the encounter happens. */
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
  /** What draws the group in; the one thing the players are told. */
  hook: string;
  scenes: readonly DossierScene[];
  places: readonly DossierPlace[];
  npcs: readonly DossierNpc[];
  encounters: readonly DossierEncounter[];
  treasures: readonly DossierTreasure[];
  secrets: readonly DossierSecret[];
};
