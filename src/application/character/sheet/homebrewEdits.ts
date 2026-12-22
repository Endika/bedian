import type { Character } from '../../../domain/character/Character';
import type { HomebrewItem, HomebrewUses } from '../../../domain/character/Homebrew';
import type { RuleProfile } from '../../../domain/rules/RuleProfile';
import { armorRivals } from './edits';

function withHomebrew(character: Character, items: readonly HomebrewItem[]): Character {
  const { homebrew: _, ...rest } = character;
  return items.length === 0 ? rest : { ...rest, homebrew: items };
}

const edited = (
  character: Character,
  id: string,
  edit: (item: HomebrewItem) => HomebrewItem,
): Character =>
  withHomebrew(
    character,
    (character.homebrew ?? []).map((item) => (item.id === id ? edit(item) : item)),
  );

/** Wearing a homebrew armor or shield takes off the one worn before, homebrew or not. */
export function withHomebrewEquipped(
  character: Character,
  profile: RuleProfile,
  id: string,
  equipped: boolean,
): Character {
  const items = character.homebrew ?? [];
  const rivals = items
    .filter((item) => equipped && item.id === id)
    .flatMap(({ baseItemId }) => armorRivals(profile, baseItemId));
  return withHomebrew(
    {
      ...character,
      equipment: character.equipment.map((entry) =>
        rivals.includes(entry.itemId) ? { ...entry, equipped: false } : entry,
      ),
    },
    items.map((item) => {
      if (item.id === id) return { ...item, equipped };
      return rivals.includes(item.baseItemId) ? { ...item, equipped: false } : item;
    }),
  );
}

function spent(uses: HomebrewUses): HomebrewUses {
  if (uses.kind === 'always') return uses;
  return uses.kind === 'daily'
    ? { ...uses, spent: true }
    : { ...uses, left: Math.max(0, uses.left - 1) };
}

function recovered(uses: HomebrewUses): HomebrewUses {
  if (uses.kind === 'always') return uses;
  return uses.kind === 'daily' ? { ...uses, spent: false } : { ...uses, left: uses.maximum };
}

export const withHomebrewUseSpent = (character: Character, id: string): Character =>
  edited(character, id, (item) => ({ ...item, uses: spent(item.uses) }));

export const withHomebrewRecovered = (character: Character, id: string): Character =>
  edited(character, id, (item) => ({ ...item, uses: recovered(item.uses) }));

export const withoutHomebrew = (character: Character, id: string): Character =>
  withHomebrew(
    character,
    (character.homebrew ?? []).filter((item) => item.id !== id),
  );

export const withNewHomebrew = (character: Character, item: HomebrewItem): Character =>
  withHomebrew(character, [...(character.homebrew ?? []), item]);

/** Leaves an item as it was, back in its place of the list if it was put down. */
export function withHomebrewRestored(
  character: Character,
  item: HomebrewItem,
  index: number,
): Character {
  const items = character.homebrew ?? [];
  if (items.some(({ id }) => id === item.id)) return edited(character, item.id, () => item);
  return withHomebrew(character, [...items.slice(0, index), item, ...items.slice(index)]);
}
