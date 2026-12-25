// Generated from src/domain/mechanics/srd/classMagic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FreeSpell } from '../SheetLayout.ts';
import type { ResolvedCharacter, ResolvedClass } from './resolveCharacter.ts';

const SMITE_LEVEL = 2;

/** The invocations of a warlock that cast a spell as often as it wants, and whether only on itself. */
const INVOKED: Readonly<Record<string, { spellId: string; self: boolean }>> = {
  'armor-of-shadows': { spellId: 'mage-armor', self: true },
  'ascendant-step': { spellId: 'levitate', self: true },
  'fiendish-vigor': { spellId: 'false-life', self: true },
  'mask-of-many-faces': { spellId: 'disguise-self', self: true },
  'master-of-myriad-forms': { spellId: 'alter-self', self: true },
  'misty-visions': { spellId: 'silent-image', self: false },
  'one-with-shadows': { spellId: 'invisibility', self: true },
  'otherworldly-leap': { spellId: 'jump', self: true },
  'pact-of-the-chain': { spellId: 'find-familiar', self: false },
  'visions-of-distant-realms': { spellId: 'arcane-eye', self: false },
  'whispers-of-the-grave': { spellId: 'speak-with-dead', self: false },
};

/** The invocation that casts its spell once between long rests. */
const DEPTHS = { optionId: 'gift-of-the-depths', spellId: 'water-breathing' };

function freeOf(
  { levels: { classId, level }, definition }: ResolvedClass,
  optionIds: readonly string[],
): FreeSpell[] {
  const free = (spellId: string, uses: number | null, self = false): FreeSpell => ({
    classId,
    spellId,
    uses,
    self,
  });
  switch (classId) {
    case 'paladin':
      return level < SMITE_LEVEL ? [] : [free('divine-smite', 1)];
    case 'ranger': {
      const table = definition.progression.find(({ id }) => id === 'favored-enemy');
      return [free('hunters-mark', table?.values[level - 1] ?? 0)];
    }
    case 'warlock':
      return optionIds.flatMap((id) => {
        if (id === DEPTHS.optionId) return [free(DEPTHS.spellId, 1)];
        const invoked = INVOKED[id];
        return invoked ? [free(invoked.spellId, null, invoked.self)] : [];
      });
    default:
      return [];
  }
}

/** The spells that the classes of a character always have ready and cast without a slot. */
export function freeSpells({ classes, featureOptions, profile }: ResolvedCharacter): FreeSpell[] {
  return classes
    .flatMap((one) =>
      freeOf(
        one,
        featureOptions
          .filter(({ classId }) => classId === one.levels.classId)
          .map(({ option }) => option.id),
      ),
    )
    .filter(({ spellId, uses }) => uses !== 0 && profile.spells.some(({ id }) => id === spellId));
}
