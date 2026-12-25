import type { Illustrations } from '../../application/assets/Illustrations';
import { withBase } from '../../application/navigation/paths';
import { AMBIENT_PORTRAITS } from '../../content/ambient/portraits';
import { ILLUSTRATED_CREATURES, OTHER_ANIMALS } from '../../content/creatures/images';
import { ILLUSTRATED_EQUIPMENT } from '../../content/equipment/images';
import { ILLUSTRATED_MAGIC_ITEMS } from '../../content/magic-items/images';
import { SPELL_IMAGES, SPELLS_WITH_OWN_IMAGE } from '../../content/spells/images';
import { CREATURE_STOCK } from '../../domain/board/creaturePortrait';
import { PEOPLE_PORTRAITS } from '../../domain/board/peoplePortraits';

export function createContentIllustrations(): Illustrations {
  const creatures = new Set([...ILLUSTRATED_CREATURES, ...OTHER_ANIMALS]);
  const equipment = new Set(ILLUSTRATED_EQUIPMENT);
  const magicItems = new Set(ILLUSTRATED_MAGIC_ITEMS);
  const ownSpells = new Set(SPELLS_WITH_OWN_IMAGE);
  const kindsOfSpell = new Map(Object.entries(SPELL_IMAGES));

  const creature = (monsterId: string) =>
    creatures.has(monsterId) ? withBase(`/creatures/${monsterId}.webp`) : null;

  const portrait = (name: string) =>
    name.startsWith(CREATURE_STOCK)
      ? creature(name.slice(CREATURE_STOCK.length))
      : withBase(`/portraits/${name}.webp`);

  return {
    creature,
    spell(spellId) {
      if (ownSpells.has(spellId)) return withBase(`/spells/own/${spellId}.webp`);
      const kind = kindsOfSpell.get(spellId);
      return kind ? withBase(`/spells/${kind}.webp`) : null;
    },
    equipment: (itemId) => (equipment.has(itemId) ? withBase(`/equipment/${itemId}.webp`) : null),
    magicItem: (itemId) =>
      magicItems.has(itemId) ? withBase(`/magic-items/${itemId}.webp`) : null,
    portrait,
    ambient(scriptId) {
      const name = AMBIENT_PORTRAITS.get(scriptId);
      return name === undefined ? null : portrait(name);
    },
    people: PEOPLE_PORTRAITS,
  };
}
