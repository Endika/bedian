import { ILLUSTRATED_EQUIPMENT } from '../../content/equipment/images';
import { withBase } from '../navigation/paths';

const ILLUSTRATED = new Set(ILLUSTRATED_EQUIPMENT);

/** The address of the illustration of a piece of equipment, or null when it has none (homebrew, magic items). */
export function equipmentImageUrl(itemId: string): string | null {
  return ILLUSTRATED.has(itemId) ? withBase(`/equipment/${itemId}.webp`) : null;
}
