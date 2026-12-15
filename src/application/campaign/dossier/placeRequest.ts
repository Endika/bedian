import { removeUncleanText } from '../../../domain/board/cleanText';
import { MAX_MAP_REQUEST_LENGTH } from '../../../domain/board/plan/mapRequest';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';

/**
 * What to ask the AI to draw for a place of the dossier: its name and what the group sees there,
 * in one line. The secret stays out, as the map will be drawn on the table. Null when the place has
 * neither a name nor a description.
 */
export function placeRequest({
  name,
  description,
}: Pick<DossierPlace, 'name' | 'description'>): string | null {
  const flat = (text: string) => removeUncleanText(text.replace(/\s+/g, ' ')).trim();
  const [title, about] = [flat(name), flat(description)];
  const text = title && about ? `${title}: ${about}` : title || about;
  return text === '' ? null : [...text].slice(0, MAX_MAP_REQUEST_LENGTH).join('').trim();
}
