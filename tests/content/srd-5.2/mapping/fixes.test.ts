import { describe, expect, it } from 'vitest';
import { parseClassFixes } from '../../../../src/content/srd-5.2/mapping/fixes';
import { realFixes } from './realFixes';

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
  effects: {
    monk: [{ kind: 'unarmored-ac', abilities: ['wis'], allowsShield: false, minClassLevel: 2 }],
  },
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

describe('parseClassFixes', () => {
  it('gives the tables back as they are', () => {
    expect(parseClassFixes(valid)).toStrictEqual(valid);
  });

  it('accepts the fix files of the repository', () => {
    expect(Object.keys(realFixes)).toEqual(Object.keys(valid));
    expect(Object.values(realFixes).every((entries) => Object.keys(entries).length > 0)).toBe(true);
  });

  it('accepts a speed without a note', () => {
    const monsterSpeeds = { wolf: [{ mode: 'walk', metres: 12, note: null }] };
    expect(parseClassFixes({ ...valid, monsterSpeeds }).monsterSpeeds).toStrictEqual(monsterSpeeds);
  });

  it('accepts a stack of a category and a stack of the chosen tool', () => {
    const packages = {
      a: [
        { categoryId: 'x', quantity: 1 },
        { chosenTool: true, quantity: 1 },
      ],
    };
    expect(parseClassFixes({ ...valid, packages }).packages).toStrictEqual(packages);
  });

  it.each([
    'packages',
    'packContents',
    'choices',
    'optionGrants',
    'optionPrerequisites',
    'featIncreases',
    'featChoices',
    'replacementRules',
    'effects',
    'weaponMastery',
    'toolCategories',
    'featureLanguages',
    'subclassSpells',
    'lineageSpells',
    'speciesSpells',
    'progressionColumns',
    'magicItemRestrictions',
    'magicItemVariants',
    'monsterInitiatives',
    'monsterSpeeds',
    'monsterRecords',
    'monsterForms',
    'ruleAliases',
  ])('refuses %s that is not an object', (name) => {
    for (const bad of [[], null, 'x', 3]) {
      expect(() => parseClassFixes({ ...valid, [name]: bad })).toThrow(
        `Fix table "${name}" must be an object`,
      );
    }
  });

  it.each<[string, string, unknown]>([
    ['packages', 'a stack that is not an object', { 'bard:a': [3] }],
    ['packages', 'a list that is not a list', { 'bard:a': {} }],
    ['packages', 'a stack without quantity', { 'bard:a': [{ itemId: 'x' }] }],
    ['packages', 'a stack with a text quantity', { 'bard:a': [{ itemId: 'x', quantity: '1' }] }],
    ['packages', 'a stack that names nothing', { 'bard:a': [{ quantity: 1 }] }],
    [
      'packages',
      'a stack with a false chosen tool',
      { 'bard:a': [{ chosenTool: false, quantity: 1 }] },
    ],
    ['choices', 'a choice that is not an object', { f: [3] }],
    ['choices', 'a choice without id', { f: [{ kind: 'language', count: 1 }] }],
    ['choices', 'a choice of an unknown kind', { f: [{ kind: 'toString', id: 'x', count: 1 }] }],
    ['choices', 'a choice without kind', { f: [{ id: 'x' }] }],
    ['choices', 'a skill choice without pool', { f: [{ kind: 'skill', id: 'x', count: 1 }] }],
    ['choices', 'a language choice without count', { f: [{ kind: 'language', id: 'x' }] }],
    [
      'choices',
      'a feat choice without alternatives',
      { f: [{ kind: 'feat', id: 'x', category: 'c', anyFeat: false }] },
    ],
    [
      'choices',
      'a feat choice without category',
      { f: [{ kind: 'feat', id: 'x', alternativeIds: [], anyFeat: false }] },
    ],
    [
      'choices',
      'a feat choice without anyFeat',
      { f: [{ kind: 'feat', id: 'x', category: 'c', alternativeIds: [] }] },
    ],
    [
      'choices',
      'a feat choice with a numeric anyFeat',
      { f: [{ kind: 'feat', id: 'x', category: 'c', alternativeIds: [], anyFeat: 1 }] },
    ],
    [
      'choices',
      'an options choice without options',
      { f: [{ kind: 'options', id: 'x', count: 1, countProgressionId: null }] },
    ],
    ['optionGrants', 'grants that are not an object', { a: [] }],
    ['optionGrants', 'grants without armor', { a: { weaponCategories: [] } }],
    ['optionGrants', 'grants without weapons', { a: { armorCategories: [] } }],
    ['optionGrants', 'grants of numbers', { a: { weaponCategories: [1], armorCategories: [] } }],
    ['featIncreases', 'an increase that is not an object', { a: 3 }],
    ['featIncreases', 'abilities that are not text', { a: { abilityIds: [1], shapes: [[1]] } }],
    ['featIncreases', 'shapes that are not lists', { a: { abilityIds: ['str'], shapes: [1] } }],
    ['featIncreases', 'shapes of text', { a: { abilityIds: ['str'], shapes: [['1']] } }],
    ['featIncreases', 'no shapes', { a: { abilityIds: ['str'] } }],
    ['featChoices', 'a choice that is not an object', { a: 3 }],
    ['featChoices', 'a choice that is null', { a: null }],
    [
      'featChoices',
      'a tool category that is a number',
      { a: { kind: 'proficiencies', count: 3, skills: true, toolCategoryId: 3 } },
    ],
    [
      'featIncreases',
      'shapes with a list of text after a good one',
      { a: { abilityIds: ['str'], shapes: [[1], ['1']] } },
    ],
    [
      'featIncreases',
      'a shape with text after a number',
      { a: { abilityIds: ['str'], shapes: [[1, '1']] } },
    ],
    ['featChoices', 'a kind that is unknown', { a: { kind: 'pets' } }],
    ['featChoices', 'spells without their list', { a: { kind: 'spells', cantrips: 1 } }],
    [
      'featChoices',
      'a count of text',
      { a: { kind: 'proficiencies', count: '3', skills: true, toolCategoryId: null } },
    ],
    [
      'featChoices',
      'an extra key',
      { a: { kind: 'proficiencies', count: 3, skills: true, toolCategoryId: null, max: 1 } },
    ],
    [
      'featChoices',
      'replacements of text',
      {
        a: {
          kind: 'spells',
          listClassIds: ['wizard'],
          abilityIds: ['int'],
          cantrips: 2,
          spells: 1,
          spellLevel: 1,
          replacements: '1',
        },
      },
    ],
    ['replacementRules', 'a rule that is not an object', { a: 3 }],
    [
      'replacementRules',
      'choices of which only some are numbers',
      {
        a: {
          cantrips: 1,
          prepared: null,
          bonusCantrips: null,
          fightingStyles: 0,
          choices: { x: 1, y: 'a' },
        },
      },
    ],
    [
      'replacementRules',
      'a limit of text',
      { a: { cantrips: '1', prepared: null, bonusCantrips: null, fightingStyles: 0, choices: {} } },
    ],
    [
      'replacementRules',
      'fighting styles of text',
      { a: { cantrips: 1, prepared: null, bonusCantrips: null, fightingStyles: '1', choices: {} } },
    ],
    [
      'replacementRules',
      'choices that are not numbers',
      {
        a: {
          cantrips: 1,
          prepared: null,
          bonusCantrips: null,
          fightingStyles: 0,
          choices: { x: 'a' },
        },
      },
    ],
    [
      'replacementRules',
      'an unknown key',
      {
        a: {
          cantrips: 1,
          prepared: null,
          bonusCantrips: null,
          fightingStyles: 0,
          choices: {},
          extra: 1,
        },
      },
    ],
    ['featIncreases', 'an unknown key', { a: { abilityIds: ['str'], shapes: [[1]], max: 3 } }],
    ['optionPrerequisites', 'a prerequisite that is not an object', { a: 3 }],
    ['optionPrerequisites', 'a text level', { a: { level: '5' } }],
    ['optionPrerequisites', 'a numeric option', { a: { optionId: 5 } }],
    ['optionPrerequisites', 'an unknown key', { a: { levels: 5 } }],
    [
      'packages',
      'one bad stack among good ones',
      { a: [{ itemId: 'x', quantity: 1 }, { quantity: 1 }] },
    ],
    ['packContents', 'a content that is not an object', { p: [3] }],
    ['packContents', 'a list that is not a list', { p: {} }],
    ['packContents', 'a content without quantity', { p: [{ itemId: 'x' }] }],
    ['packContents', 'a content without item', { p: [{ quantity: 1 }] }],
    ['packContents', 'a content with a numeric item', { p: [{ itemId: 3, quantity: 1 }] }],
    ['packContents', 'a content with a text quantity', { p: [{ itemId: 'x', quantity: '1' }] }],
    ['packContents', 'a content with no pieces', { p: [{ itemId: 'x', quantity: 0 }] }],
    ['packContents', 'a content with a fraction', { p: [{ itemId: 'x', quantity: 1.5 }] }],
    ['packContents', 'a content with a note', { p: [{ itemId: 'x', quantity: 1, note: 'y' }] }],
    ['effects', 'effects that are not a list', { x: {} }],
    ['effects', 'an effect that is not an object', { x: [3] }],
    ['effects', 'an effect that is null', { x: [null] }],
    ['effects', 'an effect that is text', { x: ['half-proficiency-unskilled'] }],
    ['effects', 'an effect of an unknown kind', { x: [{ kind: 'toString' }] }],
    ['effects', 'an effect without kind', { x: [{ perLevel: 1, scope: 'class' }] }],
    ['effects', 'a good effect and a bad one', { x: [{ kind: 'half-proficiency-unskilled' }, 3] }],
    [
      'effects',
      'a text minimum class level',
      { x: [{ kind: 'half-proficiency-unskilled', minClassLevel: '2' }] },
    ],
    [
      'effects',
      'an effect with an extra field',
      { x: [{ kind: 'half-proficiency-unskilled', a: 1 }] },
    ],
    ['weaponMastery', 'a text number', { rogue: '2' }],
    ['toolCategories', 'categories of numbers', { bard: [1] }],
    ['subclassSpells', 'a row that is not an object', { s: [3] }],
    ['subclassSpells', 'a row that is not a list', { s: {} }],
    ['subclassSpells', 'a row without level', { s: [{ spellIds: [] }] }],
    ['subclassSpells', 'a text level', { s: [{ level: '3', spellIds: [] }] }],
    ['subclassSpells', 'a row without spells', { s: [{ level: 3 }] }],
    ['subclassSpells', 'spells of numbers', { s: [{ level: 3, spellIds: [1] }] }],
    ['subclassSpells', 'a numeric option', { s: [{ level: 3, optionId: 1, spellIds: [] }] }],
    ['subclassSpells', 'an unknown key', { s: [{ level: 3, spellIds: [], extra: 'x' }] }],
    ['lineageSpells', 'a spell that is not an object', { l: [3] }],
    ['lineageSpells', 'a spell without level', { l: [{ spellId: 'x' }] }],
    ['lineageSpells', 'a text level', { l: [{ level: '1', spellId: 'x' }] }],
    ['lineageSpells', 'a spell without id', { l: [{ level: 1 }] }],
    ['lineageSpells', 'a numeric id', { l: [{ level: 1, spellId: 1 }] }],
    ['lineageSpells', 'an unknown key', { l: [{ level: 1, spellId: 'x', extra: 1 }] }],
    ['speciesSpells', 'a spell without id', { t: [{ level: 1 }] }],
    ['progressionColumns', 'a column that is not an object', { s: [3] }],
    ['progressionColumns', 'a column that is not a list', { s: {} }],
    ['progressionColumns', 'a column without id', { s: [{ unit: 'count', values: [1] }] }],
    ['progressionColumns', 'a numeric id', { s: [{ id: 1, unit: 'count', values: [1] }] }],
    ['progressionColumns', 'a column without unit', { s: [{ id: 'x', values: [1] }] }],
    ['progressionColumns', 'an unknown unit', { s: [{ id: 'x', unit: 'toString', values: [1] }] }],
    ['progressionColumns', 'a column without values', { s: [{ id: 'x', unit: 'count' }] }],
    [
      'progressionColumns',
      'values that are not a list',
      { s: [{ id: 'x', unit: 'count', values: 1 }] },
    ],
    [
      'progressionColumns',
      'values with some text',
      { s: [{ id: 'x', unit: 'count', values: [1, 'x'] }] },
    ],
    ['progressionColumns', 'values of text', { s: [{ id: 'x', unit: 'count', values: ['1'] }] }],
    [
      'progressionColumns',
      'an unknown key',
      { s: [{ id: 'x', unit: 'count', values: [1], extra: 1 }] },
    ],
    ['magicItemRestrictions', 'a text that is a number', { 'staff-of-the-woodlands': 1 }],
    ['magicItemRestrictions', 'a list of texts', { 'staff-of-the-woodlands': ['un druida'] }],
    ['magicItemVariants', 'a version that is not an object', { p: [3] }],
    ['magicItemVariants', 'versions that are not a list', { p: {} }],
    ['magicItemVariants', 'a version without id', { p: [{ rarity: 'common' }] }],
    ['magicItemVariants', 'a numeric id', { p: [{ id: 1, rarity: 'common' }] }],
    ['magicItemVariants', 'a version without rarity', { p: [{ id: 'x' }] }],
    ['magicItemVariants', 'an unknown rarity', { p: [{ id: 'x', rarity: 'toString' }] }],
    ['magicItemVariants', 'the variable rarity', { p: [{ id: 'x', rarity: 'varies' }] }],
    ['magicItemVariants', 'an unknown key', { p: [{ id: 'x', rarity: 'rare', extra: 1 }] }],
    ['monsterInitiatives', 'one number', { g: [1] }],
    ['monsterInitiatives', 'three numbers', { g: [1, 2, 3] }],
    ['monsterInitiatives', 'a text modifier', { g: ['1', 2] }],
    ['monsterInitiatives', 'a text score', { g: [1, '2'] }],
    ['monsterInitiatives', 'no list', { g: null }],
    ['monsterSpeeds', 'speeds that are not a list', { g: {} }],
    ['monsterSpeeds', 'a speed that is not an object', { g: [null] }],
    ['monsterSpeeds', 'a speed without mode', { g: [{ metres: 1, note: null, x: 1 }] }],
    ['monsterSpeeds', 'a numeric mode', { g: [{ mode: 1, metres: 1, note: null }] }],
    ['monsterSpeeds', 'a text distance', { g: [{ mode: 'walk', metres: '1', note: null }] }],
    ['monsterSpeeds', 'a numeric note', { g: [{ mode: 'walk', metres: 1, note: 2 }] }],
    ['monsterSpeeds', 'an extra key', { g: [{ mode: 'walk', metres: 1, note: null, x: 1 }] }],
    ['monsterSpeeds', 'a missing key', { g: [{ mode: 'walk', metres: 1 }] }],
    ['monsterRecords', 'a record that is not an object', { g: null }],
    ['monsterRecords', 'a record without index', { g: {} }],
    ['monsterRecords', 'a numeric index', { g: { index: 1 } }],
    ['monsterForms', 'a numeric monster', { g: 1 }],
    ['ruleAliases', 'a numeric entry', { g: 1 }],
  ])('refuses %s with %s', (name, _what, table) => {
    expect(() => parseClassFixes({ ...valid, [name]: table })).toThrow(
      `Fix table "${name}" has a malformed entry`,
    );
  });

  it.each([
    ['a table that is not a list', {}],
    ['a section that is not an object', [null]],
    ['a section without parent', [{ id: 'a' }]],
    ['a section with an extra key', [{ id: 'a', parentId: null, x: 1 }]],
    ['a numeric id', [{ id: 1, parentId: null }]],
    ['a numeric parent', [{ id: 'a', parentId: 1 }]],
    ['a sidebar flag that is false', [{ id: 'a', parentId: null, sidebar: false }]],
    ['a three keys section without sidebar', [{ id: 'a', parentId: null, x: true }]],
    ['four keys', [{ id: 'a', parentId: null, sidebar: true, x: 1 }]],
  ])('refuses ruleSections with %s', (_what, table) => {
    expect(() => parseClassFixes({ ...valid, ruleSections: table })).toThrow(
      /Fix table "ruleSections" (must be a list|has a malformed entry 0)/,
    );
  });

  it('names the position of the malformed section', () => {
    expect(() =>
      parseClassFixes({ ...valid, ruleSections: [{ id: 'a', parentId: null }, 3] }),
    ).toThrow('Fix table "ruleSections" has a malformed entry 1');
  });

  it.each(['count', 'die', 'd6', 'bonus', 'metres'])('accepts the %s unit of a column', (unit) => {
    const progressionColumns = { s: [{ id: 'x', unit, values: [1] }] };
    expect(parseClassFixes({ ...valid, progressionColumns }).progressionColumns).toStrictEqual(
      progressionColumns,
    );
  });

  it.each(['common', 'uncommon', 'rare', 'very-rare', 'legendary', 'artifact'])(
    'accepts the %s rarity of a version',
    (rarity) => {
      const magicItemVariants = { p: [{ id: 'x', rarity }] };
      expect(parseClassFixes({ ...valid, magicItemVariants }).magicItemVariants).toStrictEqual(
        magicItemVariants,
      );
    },
  );

  it('names the entry that is malformed', () => {
    expect(() => parseClassFixes({ ...valid, weaponMastery: { rogue: 2, paladin: 'x' } })).toThrow(
      'Fix table "weaponMastery" has a malformed entry "paladin"',
    );
  });

  it.each([
    'abilityScoreGeneration',
    'languageTables',
    'levelAdvancement',
    'multiclassing',
    'travel',
  ])('refuses %s that is not an object', (name) => {
    for (const value of [null, [], 'x', 3]) {
      expect(() => parseClassFixes({ ...valid, [name]: value })).toThrow(
        `Fix table "${name}" must be an object`,
      );
    }
  });

  it.each(['startingAtHigherLevels', 'encounterXpBudget', 'trapSeverities'])(
    'refuses %s that is not a list of objects',
    (name) => {
      expect(() => parseClassFixes({ ...valid, [name]: {} })).toThrow(
        `Fix table "${name}" must be a list`,
      );
      expect(() => parseClassFixes({ ...valid, [name]: [{}, 3] })).toThrow(
        `Fix table "${name}" has a malformed entry 1`,
      );
      expect(() => parseClassFixes({ ...valid, [name]: [null] })).toThrow(
        `Fix table "${name}" has a malformed entry 0`,
      );
      expect(() => parseClassFixes({ ...valid, [name]: [[]] })).toThrow(
        `Fix table "${name}" has a malformed entry 0`,
      );
    },
  );
});

describe('the effects fix', () => {
  const kinds: Record<string, unknown>[] = [
    { kind: 'max-hp', perLevel: 1, scope: 'class' },
    { kind: 'max-hp', perLevel: 2, scope: 'character', minClassLevel: 3 },
    { kind: 'speed', addMetres: 3, unless: 'heavy-armor' },
    { kind: 'speed', addMetres: 3, unless: 'armor' },
    { kind: 'base-speed', metres: 10.5 },
    { kind: 'ac-bonus', value: 1, when: 'armored' },
    { kind: 'unarmored-ac', abilities: ['con'], allowsShield: true },
    { kind: 'initiative', add: 'proficiency' },
    { kind: 'half-proficiency-unskilled' },
    { kind: 'extra-cantrips', count: 1, listClassId: null },
    { kind: 'extra-cantrips', count: 2, listClassId: 'cleric' },
    { kind: 'ability-increase', abilities: ['str', 'con'], value: 4, max: 25 },
    { kind: 'save-proficiency', abilities: 'all' },
    { kind: 'save-proficiency', abilities: ['wis', 'cha'] },
    { kind: 'save-bonus', ability: 'cha', minimum: 1 },
    { kind: 'skill-bonus', skillIds: ['arcana', 'religion'], ability: 'wis', minimum: 1 },
    { kind: 'speed-column', progressionId: 'unarmored-movement', unless: 'armor' },
    { kind: 'ac-bonus', value: 1, when: 'always' },
    { kind: 'initiative', add: 'half-proficiency' },
    { kind: 'speed-column', progressionId: 'unarmored-movement', unless: 'heavy-armor' },
  ];
  const parse = (effect: unknown) =>
    parseClassFixes({ ...valid, effects: { source: [effect] } }).effects;

  it.each(kinds)('accepts %j', (effect) => {
    expect(parse(effect)).toStrictEqual({ source: [effect] });
  });

  const fieldsOf = (effect: Record<string, unknown>) =>
    Object.keys(effect).filter((key) => key !== 'kind' && key !== 'minClassLevel');

  const broken = kinds.flatMap((effect) => [
    { ...effect, extra: 1 },
    ...fieldsOf(effect).flatMap((key) => {
      const { [key]: _removed, ...without } = effect;
      return [
        without,
        { ...effect, [key]: {} },
        { ...effect, [key]: 'x' },
        { ...effect, [key]: [1] },
      ];
    }),
  ]);

  it.each(
    broken.filter(
      (effect) =>
        effect.ability !== 'x' && effect.progressionId !== 'x' && effect.listClassId !== 'x',
    ),
  )('refuses %j', (effect) => {
    expect(() => parse(effect)).toThrow('Fix table "effects" has a malformed entry "source"');
  });
});
