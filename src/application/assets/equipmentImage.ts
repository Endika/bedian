import { EQUIPMENT_IMAGE_KEYS } from '../../content/equipment/images';
import { withBase } from '../navigation/paths';

const IMAGES = new Map(Object.entries(EQUIPMENT_IMAGE_KEYS));

/** The address of the illustration of a piece of equipment, or null when it has none (homebrew, magic items). */
export function equipmentImageUrl(itemId: string): string | null {
  const key = IMAGES.get(itemId);
  return key === undefined ? null : withBase(`/equipment/${key}.webp`);
}
