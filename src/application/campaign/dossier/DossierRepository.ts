import type { Dossier } from '../../../domain/campaign/dossier/Dossier';

export type DossierError = 'forbidden' | 'conflict' | 'invalid' | 'network' | 'unknown';

export type DossierResult<T> = { ok: true; value: T } | { ok: false; error: DossierError };

export type StoredDossier = {
  dossier: Dossier | null;
  version: number;
  /** Links to missing places removed on reading. */
  cleaned?: readonly string[];
};

/** As stored, readable or not. */
export type ExportedDossier = {
  campaignId: string;
  version: number;
  updatedAt: string;
  dossier: unknown;
};

export const NO_DOSSIER_VERSION = 0;

/** What the group does not know: only a gm reads or writes it; for others there is none. */
export type DossierRepository = {
  /** Null when none or not gm. An unreadable one has a null dossier. */
  load(campaignId: string): Promise<DossierResult<StoredDossier | null>>;
  /** `version` is the one read; a save in between is `conflict`. Gm only, else `forbidden`. */
  save(campaignId: string, dossier: Dossier, version: number): Promise<DossierResult<number>>;
  exportMine(): Promise<DossierResult<readonly ExportedDossier[]>>;
  /**
   * Null also when not their campaign or the server does not keep it yet. May name a removed scene.
   */
  currentScene(campaignId: string): Promise<DossierResult<string | null>>;
  /** Gm only, else `forbidden`; null is no scene. */
  setCurrentScene(campaignId: string, sceneId: string | null): Promise<DossierResult<null>>;
};
