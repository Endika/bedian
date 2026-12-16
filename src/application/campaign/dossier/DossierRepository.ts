import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

export type DossierError = 'forbidden' | 'conflict' | 'invalid' | 'network' | 'unknown';

export type DossierResult<T> = { ok: true; value: T } | { ok: false; error: DossierError };

/**
 * A dossier and the version it was read at; saving needs that version back. The dossier is null when
 * what is stored can no longer be read (it was written around the app): the version is still there,
 * so the game master may save a new dossier over it.
 */
export type StoredDossier = {
  dossier: Dossier | null;
  version: number;
  /** The paths of the links to places that were not there and were taken out when it was read; missing when none were. */
  cleaned?: readonly string[];
};

/** A dossier as the export of the person's own data shows it: what is stored, as it is, readable or not. */
export type ExportedDossier = {
  campaignId: string;
  version: number;
  updatedAt: string;
  dossier: unknown;
};

/** The version a campaign has before its first save. */
export const NO_DOSSIER_VERSION = 0;

/**
 * The dossier of a campaign: what the game master knows and the group does not. Only a gm of the
 * campaign reads or writes it; for anyone else it is as if there were none.
 */
export type DossierRepository = {
  /** Null when the campaign has no dossier yet, and for anyone who is not its gm. One that cannot be read comes with a null dossier. */
  load(campaignId: string): Promise<DossierResult<StoredDossier | null>>;
  /**
   * Keeps the dossier and answers its new version. `version` is the one read, or `NO_DOSSIER_VERSION`
   * for the first save; if someone saved in between, `conflict` and nothing is written. Only a gm
   * may, or `forbidden`; a dossier the limits refuse is `invalid`.
   */
  save(campaignId: string, dossier: Dossier, version: number): Promise<DossierResult<number>>;
  /** The dossiers of the campaigns the person runs, for the export of their data. */
  exportMine(): Promise<DossierResult<readonly ExportedDossier[]>>;
  /** The id of the scene the group is in; null when none, when the campaign is not the person's, and when the server does not keep it yet. It may name a scene the dossier no longer has. */
  currentScene(campaignId: string): Promise<DossierResult<string | null>>;
  /** Only a gm may, or `forbidden`; null says the group is in no scene. */
  setCurrentScene(campaignId: string, sceneId: string | null): Promise<DossierResult<null>>;
};
