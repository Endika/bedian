// Generated from src/application/character/sheet/edits.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type {
  Character,
  EquipmentEntry,
  Keepsake,
  Personality,
} from '../../../domain/character/Character.ts';
import type { RuleProfile } from '../../../domain/rules/RuleProfile.ts';
import { clamp } from '../../../domain/shared/clamp.ts';
import {
  MAX_NAME_LENGTH,
  MAX_NOTES_LENGTH,
  MAX_PERSONALITY_LENGTH,
  type WizardIssue,
} from '../wizard/validate.ts';

export const MAX_STACK = 9999;
export const MAX_COINS = 999999;
export const MAX_KEEPSAKE_NAME = 80;
export const MAX_KEEPSAKES = 60;
export const MAX_TEMPORARY_HIT_POINTS = 999;

const NO_PERSONALITY: Personality = {
  traits: '',
  ideals: '',
  bonds: '',
  flaws: '',
  relationships: '',
};

/** The whole number a text holds, or null for anything else: the fields of the sheet never take a sign or a decimal. */
export function parseCount(text: string): number | null {
  return /^\d{1,7}$/.test(text.trim()) ? Number.parseInt(text, 10) : null;
}

export function renamed(character: Character, name: string): Character {
  return { ...character, name };
}

/** Healing raises the current hit points up to the maximum; damage takes the temporary ones first. */
export function adjustHitPoints(character: Character, maximum: number, delta: number): Character {
  const { current, temporary } = character.hitPoints;
  // Nothing changes for zero either way, as long as the current points are within the maximum.
  // Stryker disable next-line EqualityOperator: equivalent, see above
  if (delta >= 0) {
    return {
      ...character,
      hitPoints: { current: Math.min(maximum, current + delta), temporary },
    };
  }
  const absorbed = Math.min(temporary, -delta);
  return {
    ...character,
    hitPoints: {
      current: Math.max(0, current - (-delta - absorbed)),
      temporary: temporary - absorbed,
    },
  };
}

export function withCurrentHitPoints(
  character: Character,
  maximum: number,
  value: number,
): Character {
  return {
    ...character,
    hitPoints: { ...character.hitPoints, current: clamp(value, 0, maximum) },
  };
}

export function withTemporaryHitPoints(character: Character, value: number): Character {
  return {
    ...character,
    hitPoints: { ...character.hitPoints, temporary: clamp(value, 0, MAX_TEMPORARY_HIT_POINTS) },
  };
}

/** The size of a stack of items: at least one, since a stack of none is put down with `withoutItem`. */
export function withQuantity(character: Character, itemId: string, quantity: number): Character {
  const amount = clamp(quantity, 1, MAX_STACK);
  return {
    ...character,
    equipment: character.equipment.map((entry) =>
      entry.itemId === itemId ? { ...entry, quantity: amount } : entry,
    ),
  };
}

/** Puts a whole stack down. */
export const withoutItem = (character: Character, itemId: string): Character => ({
  ...character,
  equipment: character.equipment.filter((entry) => entry.itemId !== itemId),
});

/** Takes a stack that was put down back, in the place it had in the list. */
export function withRestoredItem(
  character: Character,
  entry: EquipmentEntry,
  index: number,
): Character {
  if (character.equipment.some(({ itemId }) => itemId === entry.itemId)) return character;
  return {
    ...character,
    equipment: [...character.equipment.slice(0, index), entry, ...character.equipment.slice(index)],
  };
}

/** Adds items to the stack the character has of them, or starts one; what is added is not worn until the person says so. */
export function withItem(character: Character, itemId: string, quantity: number): Character {
  const held = character.equipment.some((entry) => entry.itemId === itemId);
  return {
    ...character,
    equipment: held
      ? character.equipment.map((entry) =>
          entry.itemId === itemId
            ? { ...entry, quantity: clamp(entry.quantity + quantity, 1, MAX_STACK) }
            : entry,
        )
      : [
          ...character.equipment,
          { itemId, quantity: clamp(quantity, 1, MAX_STACK), equipped: false },
        ],
  };
}

/** With no things of the story the sheet has no list of them, so that an older reader still reads it. */
function withKeepsakes(character: Character, keepsakes: readonly Keepsake[]): Character {
  const { keepsakes: _before, ...rest } = character;
  return keepsakes.length === 0 ? rest : { ...rest, keepsakes };
}

/** Adds a thing of the story to those of the same name, or as a new one; a full list takes no new ones. */
export function withKeepsake(character: Character, name: string, quantity: number): Character {
  const held = character.keepsakes ?? [];
  if (held.some((one) => one.name === name)) {
    return withKeepsakes(
      character,
      held.map((one) =>
        one.name === name
          ? { ...one, quantity: clamp(one.quantity + quantity, 1, MAX_STACK) }
          : one,
      ),
    );
  }
  if (held.length >= MAX_KEEPSAKES) return character;
  return withKeepsakes(character, [...held, { name, quantity: clamp(quantity, 1, MAX_STACK) }]);
}

/** Puts every thing of that name down. */
export const withoutKeepsake = (character: Character, name: string): Character =>
  withKeepsakes(
    character,
    (character.keepsakes ?? []).filter((one) => one.name !== name),
  );

/** The armors that cannot be worn at the same time as an item: a character wears one suit and one shield. */
export const armorRivals = (profile: RuleProfile, itemId: string): readonly string[] =>
  profile.armors
    .filter(({ id }) => id === itemId)
    .flatMap(({ category }) =>
      profile.armors
        .filter((armor) => (armor.category === 'shield') === (category === 'shield'))
        .map(({ id }) => id),
    );

/** Wearing armor takes off the armor worn before, and the same goes for a shield. */
export function withEquipped(
  character: Character,
  profile: RuleProfile,
  itemId: string,
  equipped: boolean,
): Character {
  const rivals = armorRivals(profile, itemId).filter(() => equipped);
  const { homebrew } = character;
  return {
    ...character,
    equipment: character.equipment.map((entry) => {
      if (entry.itemId === itemId) return { ...entry, equipped };
      return rivals.includes(entry.itemId) ? { ...entry, equipped: false } : entry;
    }),
    ...(homebrew === undefined
      ? {}
      : {
          homebrew: homebrew.map((item) =>
            rivals.includes(item.baseItemId) ? { ...item, equipped: false } : item,
          ),
        }),
  };
}

export function withCoins(character: Character, currencyId: string, amount: number): Character {
  return { ...character, coins: { ...character.coins, [currencyId]: clamp(amount, 0, MAX_COINS) } };
}

export function withPersonality(
  character: Character,
  field: keyof Personality,
  text: string,
): Character {
  const current = character.personality === null ? NO_PERSONALITY : character.personality;
  return { ...character, personality: { ...current, [field]: text } };
}

export const withNotes = (character: Character, notes: string): Character => ({
  ...character,
  notes,
});

/** Experience only grows, and never past what the last level asks for. */
export function withExperience(
  character: Character,
  profile: RuleProfile,
  amount: number,
): Character {
  const ceiling = profile.xpByLevel.reduce((top, xp) => Math.max(top, xp), 0);
  return { ...character, xp: clamp(character.xp + Math.max(0, amount), 0, ceiling) };
}

/** What gets written: the name and the texts without the blanks around them, and no personality at all when it is empty. */
export function tidied(character: Character): Character {
  const trimmed =
    character.personality === null
      ? null
      : {
          traits: character.personality.traits.trim(),
          ideals: character.personality.ideals.trim(),
          bonds: character.personality.bonds.trim(),
          flaws: character.personality.flaws.trim(),
          relationships: character.personality.relationships.trim(),
        };
  return {
    ...character,
    name: character.name.trim(),
    notes: character.notes.trim(),
    personality:
      trimmed !== null && Object.values(trimmed).some((text) => text !== '') ? trimmed : null,
  };
}

/** What keeps an edited character from being saved: the texts the sheet lets change. */
export function editIssues(character: Character): WizardIssue[] {
  const name = character.name.trim();
  const personality = character.personality === null ? NO_PERSONALITY : character.personality;
  const checks: readonly (readonly [WizardIssue['code'], string, boolean])[] = [
    ['name-missing', 'name', name === ''],
    ['name-too-long', 'name', name.length > MAX_NAME_LENGTH],
    ['notes-too-long', 'notes', character.notes.trim().length > MAX_NOTES_LENGTH],
    ...Object.entries(personality).map(
      ([field, text]) =>
        ['personality-too-long', field, text.trim().length > MAX_PERSONALITY_LENGTH] as const,
    ),
  ];
  return checks
    .filter(([, , failed]) => failed)
    .map(([code, subject]) => ({ code, subject, severity: 'error' as const }));
}
