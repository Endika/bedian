import { removeUncleanText } from '../../../domain/board/cleanText';
import { MAX_MAP_REQUEST_LENGTH } from '../../../domain/board/plan/mapRequest';
import type { DossierPlace } from '../../../domain/campaign/dossier/Dossier';

/** The secret stays out: the map is drawn on the table. Null with no name or description. */
export function placeRequest({
  name,
  description,
}: Pick<DossierPlace, 'name' | 'description'>): string | null {
  const flat = (text: string) => removeUncleanText(text.replace(/\s+/g, ' ')).trim();
  const [title, about] = [flat(name), flat(description)];
  const text = title && about ? `${title}: ${about}` : title || about;
  return text === '' ? null : [...text].slice(0, MAX_MAP_REQUEST_LENGTH).join('').trim();
}
