import { isDossierId } from '../../domain/campaign/dossier/parseDossier';
import { withBase } from './paths';

/** The query parameter that tells the map editor which dossier sent the person. */
const FROM_DOSSIER = 'dosier';

/** The map editor, with the way back to the dossier of `campaignId` that opens it. */
export const mapEditorFromDossier = (mapId: string, campaignId: string): string =>
  withBase(`/mapas/${mapId}?${FROM_DOSSIER}=${campaignId}`);

export type EditorBack = { href: string; label: string };

/** Where the editor's back link goes: the dossier named by `query`, if it names a campaign, and the library otherwise. */
export function editorBack(query: Readonly<Record<string, string>>): EditorBack {
  const campaignId = query[FROM_DOSSIER];
  return isDossierId(campaignId)
    ? { href: withBase(`/campanas/${campaignId}/dosier`), label: 'Dosier' }
    : { href: withBase('/mapas'), label: 'Mapas' };
}
