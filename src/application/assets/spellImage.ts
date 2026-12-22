import { SPELL_IMAGES, SPELLS_WITH_OWN_IMAGE } from '../../content/spells/images';
import { withBase } from '../navigation/paths';

const OWN = new Set(SPELLS_WITH_OWN_IMAGE);

/** The address of the illustration of a spell, its own or that of its kind, or null when it has none (homebrew spells). */
export function spellImageUrl(spellId: string): string | null {
  if (OWN.has(spellId)) return withBase(`/spells/own/${spellId}.webp`);
  return Object.hasOwn(SPELL_IMAGES, spellId)
    ? withBase(`/spells/${SPELL_IMAGES[spellId]}.webp`)
    : null;
}
