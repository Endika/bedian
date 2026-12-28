import { describe, expect, test } from 'vitest';
import { parseClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import { takesMore, tolerated } from '../../../domain/shared/tolerated';
import { realFixes } from './realFixes';

const EFFECTS = [
  { kind: 'max-hp', perLevel: 1, scope: 'class' },
  { kind: 'speed', addMetres: 3, unless: 'armor' },
  { kind: 'speed-column', progressionId: 'x', unless: 'heavy-armor' },
  { kind: 'base-speed', metres: 10 },
  { kind: 'ac-bonus', value: 1, when: 'armored' },
  { kind: 'unarmored-ac', abilities: ['wis'], allowsShield: false, minClassLevel: 2 },
  { kind: 'initiative', add: 'proficiency' },
  { kind: 'half-proficiency-unskilled' },
  { kind: 'extra-attack', attacks: 2 },
  { kind: 'extra-cantrips', count: 1, listClassId: 'wizard' },
  { kind: 'ability-increase', abilities: ['str'], value: 4, max: 24 },
  { kind: 'save-proficiency', abilities: ['wis'] },
  { kind: 'save-bonus', ability: 'cha', minimum: 1 },
  { kind: 'skill-bonus', skillIds: ['arcana'], ability: 'wis', minimum: 1 },
  { kind: 'resistance', damageTypeId: 'fire' },
  { kind: 'save-advantage', abilities: ['wis'] },
  { kind: 'condition-save-advantage', conditionId: 'charmed' },
  { kind: 'reroll-ones' },
  { kind: 'endures' },
];

const valid = {
  packages: { 'bard:a': [{ itemId: 'dagger', quantity: 2, note: 'x' }] },
  packContents: { 'explorers-pack': [{ itemId: 'rope', quantity: 2 }] },
  choices: {
    f: [
      { kind: 'skill', id: 's', count: 1, pool: { source: 'any', skillIds: null } },
      { kind: 'language', id: 'l', count: 1 },
      { kind: 'feat', id: 'f', category: 'fighting-style', alternativeIds: [], anyFeat: false },
      { kind: 'options', id: 'o', count: 1, countProgressionId: null, optionIds: ['a'] },
    ],
  },
  optionGrants: { a: { weaponCategories: ['martial'], armorCategories: [] } },
  optionPrerequisites: { a: { level: 5, optionId: 'b' }, b: {}, c: { level: 2 } },
  featIncreases: { grappler: { abilityIds: ['str', 'dex'], shapes: [[1]] } },
  featChoices: {
    skilled: { kind: 'proficiencies', count: 3, skills: true, toolCategoryId: null },
    'magic-initiate': {
      kind: 'spells',
      listClassIds: ['wizard'],
      abilityIds: ['int'],
      cantrips: 2,
      spells: 1,
      spellLevel: 1,
      replacements: 1,
    },
  },
  replacementRules: {
    bard: {
      cantrips: 1,
      prepared: null,
      bonusCantrips: null,
      fightingStyles: 0,
      choices: { x: 1 },
    },
  },
  effects: { all: EFFECTS },
  weaponMastery: { rogue: 2 },
  toolCategories: { bard: ['musical-instruments'] },
  featureLanguages: { f: ['thieves-cant'] },
  subclassSpells: {
    'life-domain': [
      { level: 3, spellIds: ['aid'] },
      { level: 5, optionId: 'arid', spellIds: ['fireball'] },
    ],
  },
  lineageSpells: { drow: [{ level: 1, spellId: 'dancing-lights' }] },
  speciesSpells: { tiefling: [{ level: 1, spellId: 'thaumaturgy' }] },
  spellEffects: {
    ray: {
      kind: 'attack',
      rangeFeet: 60,
      dice: { count: 1, die: 8, plus: 1, more: 1 },
      damageTypeId: 'cold',
      melee: true,
      addsModifier: true,
      drains: true,
      halfOnMiss: true,
      readies: true,
      hurled: true,
      orTypeIds: ['cold'],
      explodes: true,
      leapFeet: 30,
      also: {
        dice: { count: 2, die: 6 },
        damageTypeId: 'cold',
        abilityId: 'dex',
        aroundFeet: 5,
      },
      again: 'bonus',
      targets: { count: 3, more: 1 },
    },
    dart: {
      kind: 'sure',
      rangeFeet: 60,
      dice: { count: 1, die: 4 },
      damageTypeId: 'force',
      targets: { count: 3 },
    },
    cure: {
      kind: 'heal',
      rangeFeet: 5,
      dice: { count: 1, die: 8 },
      targets: { count: 6 },
      fixed: true,
      cures: ['blinded'],
    },
    burst: {
      kind: 'save',
      rangeFeet: 60,
      dice: { count: 1, die: 8 },
      abilityId: 'dex',
      damageTypeId: 'fire',
      halfOnSuccess: true,
      area: { shape: 'sphere', feet: 20 },
      targets: { count: 2 },
      also: { dice: { count: 4, die: 6 }, damageTypeId: 'cold' },
      leapFeet: 30,
      nearFeet: 5,
      later: { dice: { count: 5, die: 4 }, when: 'end', until: 'con' },
      conditionId: 'restrained',
      lasts: 'end',
    },
    hex: {
      kind: 'curse',
      rangeFeet: 90,
      dice: { count: 1, die: 6 },
      damageTypeId: 'necrotic',
      again: 'bonus',
    },
    snare: {
      kind: 'snare',
      rangeFeet: 0,
      dice: { count: 1, die: 6 },
      abilityId: 'str',
      damageTypeId: 'piercing',
      conditionId: 'restrained',
    },
    smite: {
      kind: 'smite',
      rangeFeet: 0,
      dice: { count: 2, die: 8 },
      damageTypeId: 'radiant',
      against: { creatureTypeIds: ['fiend'], count: 1 },
    },
    spirits: {
      kind: 'aura',
      rangeFeet: 0,
      dice: { count: 3, die: 8 },
      aroundFeet: 15,
      abilityId: 'wis',
      damageTypeId: 'radiant',
      halfOnSuccess: true,
      lasts: 'end',
    },
  },
  progressionColumns: { sorcerer: [{ id: 'metamagic', unit: 'count', values: [0, 2] }] },
  magicItemRestrictions: { 'staff-of-the-woodlands': 'un druida' },
  magicItemVariants: { 'potions-of-healing': [{ id: 'potion-of-healing', rarity: 'common' }] },
  monsterInitiatives: { goblin: [2, 12] },
  monsterSpeeds: { wolf: [{ mode: 'walk', metres: 12, note: 'solo en forma de lobo' }] },
  monsterRecords: { octopus: { index: 'octopus' } },
  monsterForms: { 'werewolf-human': 'werewolf' },
  ruleSections: [
    { id: 'combat', parentId: null },
    { id: 'combat-cover', parentId: 'combat', sidebar: true },
  ],
  ruleAliases: { PNJ: 'nonplayer-character' },
  abilityScoreGeneration: { standardArray: [15, 8] },
  languageTables: { standard: { sides: 12 } },
  levelAdvancement: { stepIds: ['choose-a-class'] },
  startingAtHigherLevels: [{ minLevel: 2, maxLevel: 4 }],
  multiclassing: { minimumScore: 13 },
  travel: { paces: [], terrains: [] },
  encounterXpBudget: [{ low: 50, moderate: 75, high: 100 }],
  trapSeverities: [{ id: 'hidden-pit', severities: [] }],
};

type Name = keyof typeof valid;

/** Reads the fixes with one table changed, or gives null when the table is refused as malformed. */
const withTable = (name: Name) => (table: unknown) => {
  try {
    return parseClassFixes({ ...valid, [name]: table })[name];
  } catch (error) {
    if (`${error}`.startsWith(`Error: Fix table "${name}" `)) return null;
    throw error;
  }
};

/** Taken as they come: what uses them checks them. */
const LOOSE: readonly Name[] = [
  'abilityScoreGeneration',
  'languageTables',
  'levelAdvancement',
  'startingAtHigherLevels',
  'multiclassing',
  'travel',
  'encounterXpBudget',
  'trapSeverities',
];

const isWholeEntry = (path: string) => /^[^.]+\?$/.test(path);

describe('parseClassFixes', () => {
  test('gives the tables back as they are', () => {
    expect(parseClassFixes(valid)).toStrictEqual(valid);
  });

  test('accepts the fix files of the repository, none of them empty', () => {
    expect(Object.keys(realFixes)).toEqual(Object.keys(valid));
    expect(Object.values(realFixes).every((entries) => Object.keys(entries).length > 0)).toBe(true);
  });

  test('refuses a field that is wrong or missing in any table, but for the few that may be', () => {
    const names = (Object.keys(valid) as Name[]).filter((name) => !LOOSE.includes(name));
    const lax = names.flatMap((name) =>
      tolerated(withTable(name), valid[name])
        .filter((path) => !isWholeEntry(path))
        .map((path) => `${name}: ${path}`),
    );
    expect(lax).toStrictEqual([
      'packages: bard:a.0.note?',
      'optionPrerequisites: a.level?',
      'optionPrerequisites: a.optionId?',
      'optionPrerequisites: c.level?',
      'featIncreases: grappler.shapes',
      'replacementRules: bard.choices.x?',
      'effects: all.5.minClassLevel?',
      'subclassSpells: life-domain.1.optionId?',
      'spellEffects: ray.dice.plus?',
      'spellEffects: ray.dice.more?',
      'spellEffects: ray.melee?',
      'spellEffects: ray.addsModifier?',
      'spellEffects: ray.drains?',
      'spellEffects: ray.halfOnMiss?',
      'spellEffects: ray.readies?',
      'spellEffects: ray.hurled?',
      'spellEffects: ray.orTypeIds?',
      'spellEffects: ray.explodes?',
      'spellEffects: ray.leapFeet?',
      'spellEffects: ray.also?',
      'spellEffects: ray.again?',
      'spellEffects: ray.targets?',
      'spellEffects: ray.targets.more?',
      'spellEffects: dart.targets?',
      'spellEffects: cure.targets?',
      'spellEffects: cure.fixed?',
      'spellEffects: cure.cures?',
      'spellEffects: burst.area?',
      'spellEffects: burst.targets?',
      'spellEffects: burst.also?',
      'spellEffects: burst.leapFeet?',
      'spellEffects: burst.nearFeet?',
      'spellEffects: burst.later?',
      'spellEffects: burst.later.until?',
      'spellEffects: burst.conditionId?',
      'spellEffects: burst.lasts?',
      'spellEffects: hex.again?',
      'spellEffects: smite.against?',
      'ruleSections: 1.sidebar?',
    ]);
  });

  test('refuses a field it does not know where that would hide a slip', () => {
    const names = (Object.keys(valid) as Name[]).filter((name) => !LOOSE.includes(name));
    const lax = names.flatMap((name) =>
      takesMore(withTable(name), valid[name])
        .filter((path) => path !== '')
        .map((path) => `${name}: ${path}`),
    );
    expect(lax).toStrictEqual([
      'packages: bard:a.0',
      'choices: f.0',
      'choices: f.0.pool',
      'choices: f.1',
      'choices: f.2',
      'choices: f.3',
      'optionGrants: a',
      'replacementRules: bard.choices',
      'monsterRecords: octopus',
    ]);
  });

  test('refuses what is no table, no list or not of objects', () => {
    for (const name of Object.keys(valid) as Name[]) {
      const shape = Array.isArray(valid[name]) ? 'a list' : 'an object';
      const bad = Array.isArray(valid[name]) ? {} : [];
      for (const table of [bad, null, 'x']) {
        expect(() => parseClassFixes({ ...valid, [name]: table })).toThrow(
          `Fix table "${name}" must be ${shape}`,
        );
      }
      if (Array.isArray(valid[name])) expect(withTable(name)([3])).toBeNull();
    }
  });

  test.each<[Name, unknown, unknown]>([
    ['effects', [{ kind: 'save-proficiency', abilities: 'all' }], [{ kind: 'toString' }]],
  ])('in %s takes %j and refuses %j', (name, good, bad) => {
    expect(withTable(name)({ x: good })).toStrictEqual({ x: good });
    expect(withTable(name)({ x: bad })).toBeNull();
  });
});
