import { isDossierId } from '../../domain/campaign/dossier/parseDossier';
import { withBase } from './paths';

const FROM_DOSSIER = 'dosier';

export const RETURN_PLACE = 'lugar';

export const mapEditorFromDossier = (mapId: string, campaignId: string, placeKey: string): string =>
  withBase(`/mapas/${mapId}?${FROM_DOSSIER}=${campaignId}&${RETURN_PLACE}=${placeKey}`);

export type EditorBack = { href: string; label: string };

export function editorBack(query: Readonly<Record<string, string>>): EditorBack {
  const campaignId = query[FROM_DOSSIER];
  if (!isDossierId(campaignId)) return { href: withBase('/mapas'), label: 'Mapas' };
  const placeKey = query[RETURN_PLACE];
  const place = placeKey ? `?${RETURN_PLACE}=${encodeURIComponent(placeKey)}` : '';
  return { href: withBase(`/campanas/${campaignId}/dosier${place}`), label: 'Dosier' };
}
