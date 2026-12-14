// Generated from src/domain/campaign/dossier/Dossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** What the game master knows about a campaign and the group does not. The ids are UUIDs made by the client. */
export type DossierScene = { id: string; title: string; summary: string };
export type DossierPlace = { id: string; name: string; description: string; secret: string };
export type DossierNpc = {
  id: string;
  name: string;
  role: string;
  personality: string;
  goal: string;
  secret: string;
};
export type DossierEncounter = {
  id: string;
  title: string;
  where: string;
  /** Free text until encounters link to the compendium. */
  foes: string;
  notes: string;
};
export type DossierTreasure = { id: string; name: string; where: string; notes: string };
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
