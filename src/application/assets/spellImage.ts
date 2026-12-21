import { SPELL_IMAGES } from '../../content/spells/images';
import { withBase } from '../navigation/paths';

/** The address of the illustration of a spell, or null when it has none (homebrew spells). */
export function spellImageUrl(spellId: string): string | null {
  return Object.hasOwn(SPELL_IMAGES, spellId)
    ? withBase(`/spells/${SPELL_IMAGES[spellId]}.webp`)
    : null;
}
