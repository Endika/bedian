// Generated from src/domain/mechanics/srd/classMagic.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { FreeSpell, MagicRecovery, Sorcery } from '../SheetLayout.ts';
import type { ResolvedCharacter, ResolvedClass } from './resolveCharacter.ts';

const SMITE_LEVEL = 2;
/** The level of a warlock from which Magical Cunning gives back all the slots. */
const ELDRITCH_MASTER_LEVEL = 20;
/** The options of Metamagic that cost two points; the others cost one. */
const DEAR_OPTIONS: readonly string[] = ['quickened-spell', 'heightened-spell'];
/** The points that a slot of each level costs, the first being of level 1, and the level of sorcerer it asks for. */
const SLOT_COSTS = [
  { cost: 2, from: 2 },
  { cost: 3, from: 3 },
  { cost: 5, from: 5 },
  { cost: 6, from: 7 },
  { cost: 7, from: 9 },
];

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

/** What a class gives back of the magic it has spent, once between long rests. */
function recoveryOf({ levels: { level }, definition }: ResolvedClass): MagicRecovery[] {
  const half = Math.ceil(level / 2);
  const gives: Readonly<Record<string, MagicRecovery['gives']>> = {
    'wizard-arcane-recovery': { kind: 'slots', levels: half },
    'warlock-magical-cunning': { kind: 'pact', whole: level >= ELDRITCH_MASTER_LEVEL },
    'sorcerer-sorcerous-restoration': { kind: 'points', points: Math.floor(level / 2) },
  };
  return definition.features.flatMap(({ id, name, level: from }) => {
    const given = gives[id];
    return given === undefined || from > level ? [] : [{ id, name, gives: given }];
  });
}

export const magicRecoveries = ({ classes }: ResolvedCharacter): MagicRecovery[] =>
  classes.flatMap(recoveryOf);

/** The sorcery points of a sorcerer and the options of Metamagic it picked; null for whoever has none. */
export function sorceryOf({ classes, featureOptions }: ResolvedCharacter): Sorcery | null {
  const own = classes.find(({ levels }) => levels.classId === 'sorcerer');
  const table = own?.definition.progression.find(({ id }) => id === 'sorcery-points');
  const level = own?.levels.level ?? 0;
  const points = table?.values[level - 1] ?? 0;
  if (points === 0) return null;
  return {
    points,
    options: featureOptions
      .filter(({ classId }) => classId === 'sorcerer')
      .map(({ option: { id, name } }) => ({ id, name, cost: DEAR_OPTIONS.includes(id) ? 2 : 1 })),
    slotCosts: SLOT_COSTS.filter(({ from }) => level >= from).map(({ cost }) => cost),
  };
}
