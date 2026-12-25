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

/** The invocations of a warlock that cast a spell without a slot: how many times between long rests, null for as often as it wants, and whether only on itself. */
const INVOKED = [
  { optionId: 'armor-of-shadows', spellId: 'mage-armor', uses: null, self: true },
  { optionId: 'ascendant-step', spellId: 'levitate', uses: null, self: true },
  { optionId: 'fiendish-vigor', spellId: 'false-life', uses: null, self: true },
  { optionId: 'gift-of-the-depths', spellId: 'water-breathing', uses: 1, self: false },
  { optionId: 'mask-of-many-faces', spellId: 'disguise-self', uses: null, self: true },
  { optionId: 'master-of-myriad-forms', spellId: 'alter-self', uses: null, self: true },
  { optionId: 'misty-visions', spellId: 'silent-image', uses: null, self: false },
  { optionId: 'one-with-shadows', spellId: 'invisibility', uses: null, self: true },
  { optionId: 'otherworldly-leap', spellId: 'jump', uses: null, self: true },
  { optionId: 'pact-of-the-chain', spellId: 'find-familiar', uses: null, self: false },
  { optionId: 'visions-of-distant-realms', spellId: 'arcane-eye', uses: null, self: false },
  { optionId: 'whispers-of-the-grave', spellId: 'speak-with-dead', uses: null, self: false },
];

/** The value of a column of the table of a class at its level, zero when it has none. */
const tableValue = ({ levels: { level }, definition }: ResolvedClass, column: string): number =>
  definition.progression.find(({ id }) => id === column)?.values[level - 1] ?? 0;

type Free = Omit<FreeSpell, 'classId'>;

/** The spells each class casts without a slot; the ones with no uses are not cast yet. */
const FREE: readonly {
  readonly classId: string;
  readonly spellsOf: (own: ResolvedClass, optionIds: readonly string[]) => Free[];
}[] = [
  {
    classId: 'paladin',
    spellsOf: ({ levels: { level } }) => [
      { spellId: 'divine-smite', uses: level < SMITE_LEVEL ? 0 : 1, self: false },
    ],
  },
  {
    classId: 'ranger',
    spellsOf: (own) => [
      { spellId: 'hunters-mark', uses: tableValue(own, 'favored-enemy'), self: false },
    ],
  },
  {
    classId: 'warlock',
    spellsOf: (_, optionIds) =>
      INVOKED.filter(({ optionId }) => optionIds.includes(optionId)).map(
        ({ spellId, uses, self }) => ({ spellId, uses, self }),
      ),
  },
];

/** The spells that the classes of a character always have ready and cast without a slot. */
export function freeSpells({ classes, featureOptions, profile }: ResolvedCharacter): FreeSpell[] {
  const optionIds = featureOptions.map(({ option }) => option.id);
  return classes
    .flatMap((own) =>
      FREE.filter(({ classId }) => classId === own.levels.classId).flatMap(
        ({ classId, spellsOf }) => spellsOf(own, optionIds).map((spell) => ({ classId, ...spell })),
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
  if (own === undefined) return null;
  const points = tableValue(own, 'sorcery-points');
  if (points === 0) return null;
  return {
    points,
    options: featureOptions
      .filter(({ classId }) => classId === 'sorcerer')
      .map(({ option: { id, name } }) => ({ id, name, cost: DEAR_OPTIONS.includes(id) ? 2 : 1 })),
    slotCosts: SLOT_COSTS.filter(({ from }) => own.levels.level >= from).map(({ cost }) => cost),
  };
}
