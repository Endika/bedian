import { isDossierId } from '../../domain/campaign/dossier/parseDossier';
import { withBase } from './paths';

/** The query parameter that tells the map editor which dossier sent the person. */
const FROM_DOSSIER = 'dosier';

/** The parameter, in the editor and in the dossier, with the key of the place editor to come back to. */
export const RETURN_PLACE = 'lugar';

/** The map editor, with the way back to the place editor `placeKey` in the dossier of `campaignId`. */
export const mapEditorFromDossier = (mapId: string, campaignId: string, placeKey: string): string =>
  withBase(`/mapas/${mapId}?${FROM_DOSSIER}=${campaignId}&${RETURN_PLACE}=${placeKey}`);

export type EditorBack = { href: string; label: string };

/** Where the editor's back link goes: the dossier named by `query`, if it names a campaign, and the library otherwise. */
export function editorBack(query: Readonly<Record<string, string>>): EditorBack {
  const campaignId = query[FROM_DOSSIER];
  if (!isDossierId(campaignId)) return { href: withBase('/mapas'), label: 'Mapas' };
  const placeKey = query[RETURN_PLACE];
  const place = placeKey ? `?${RETURN_PLACE}=${encodeURIComponent(placeKey)}` : '';
  return { href: withBase(`/campanas/${campaignId}/dosier${place}`), label: 'Dosier' };
}
