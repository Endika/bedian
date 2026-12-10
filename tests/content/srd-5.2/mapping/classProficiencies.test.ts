import { describe, expect, it } from 'vitest';
import {
  assertToolCategoriesUsed,
  indexWeaponsByPlural,
  mapPrimaryAbilities,
  mapPrimaryAbilityMode,
  mapProficiencies,
  mapSavingThrows,
  mapSkillChoices,
  mapToolProficiencies,
} from '../../../../src/content/srd-5.2/mapping/classProficiencies';
import type { RawClass } from '../../../../src/content/srd-5.2/mapping/raw';

const ref = (index: string) => ({ index });
const skill = (index: string) => ({ item: ref(`skill-${index}`) });

const rawClass = (index: string, over: Partial<RawClass> = {}): RawClass => ({
  index,
  hit_die: 8,
  primary_ability: { ability_scores: [ref('str')] },
  proficiency_choices: [{ choose: 2, from: { options: [skill('athletics'), skill('history')] } }],
  proficiencies: [],
  saving_throws: [ref('str'), ref('con')],
  starting_equipment_options: [],
  subclasses: [],
  ...over,
});

const skillChoiceOf = () => ({
  choose: 2,
  from: { options: [skill('athletics')] },
});

const withProficiencies = (...indexes: string[]) =>
  rawClass('x', { proficiencies: indexes.map(ref) });

const weaponIds = indexWeaponsByPlural([{ id: 'rapier' }, { id: 'hand-crossbow' }, { id: 'whip' }]);

describe('indexWeaponsByPlural', () => {
  it('keys each weapon by the plural of its id', () => {
    expect(indexWeaponsByPlural([{ id: 'whip' }, { id: 'hand-crossbow' }])).toEqual(
      new Map([
        ['whips', 'whip'],
        ['hand-crossbows', 'hand-crossbow'],
      ]),
    );
  });
});

describe('assertToolCategoriesUsed', () => {
  const toolChoice = { choose: 1, from: { options: [{}] } };
  const tables = { bard: ['x'], monk: ['y'] };

  it('looks for each class by its own id', () => {
    const other = rawClass('monk', { proficiency_choices: [toolChoice] });
    const bard = rawClass('bard', { proficiency_choices: [] });
    expect(() => assertToolCategoriesUsed([other, bard], { bard: ['x'] })).toThrow(
      'The tool choice of class "bard" matches nothing in the data',
    );
  });

  it('accepts the classes that still have a tool choice', () => {
    const bard = rawClass('bard', { proficiency_choices: [toolChoice] });
    const monk = rawClass('monk', { proficiency_choices: [skillChoiceOf(), toolChoice] });
    expect(() => assertToolCategoriesUsed([bard, monk, rawClass('rogue')], tables)).not.toThrow();
  });

  it.each([
    ['a class missing from the data', [rawClass('monk', { proficiency_choices: [toolChoice] })]],
    [
      'a class that only has a skill choice',
      [
        rawClass('bard', { proficiency_choices: [toolChoice] }),
        rawClass('monk', { proficiency_choices: [skillChoiceOf()] }),
      ],
    ],
  ])('refuses %s', (_name, classes) => {
    expect(() => assertToolCategoriesUsed(classes, tables)).toThrow(/matches nothing in the data/);
  });
});

describe('mapSavingThrows', () => {
  it('takes the two abilities of the class', () => {
    expect(mapSavingThrows(rawClass('x'))).toEqual(['str', 'con']);
  });

  it.each([[[]], [['str']], [['str', 'con', 'dex']]])('refuses %j', (abilities) => {
    expect(() => mapSavingThrows(rawClass('x', { saving_throws: abilities.map(ref) }))).toThrow(
      'Class "x" must have exactly two saving throws',
    );
  });
});

describe('mapPrimaryAbilityMode', () => {
  it('needs all the abilities that are listed', () => {
    const raw = rawClass('x', { primary_ability: { ability_scores: [ref('dex'), ref('wis')] } });
    expect(mapPrimaryAbilityMode(raw)).toBe('all');
  });

  it('needs any one of the options', () => {
    const raw = rawClass('x', {
      primary_ability: {
        ability_score_options: { from: { options: [{ item: ref('str') }, { item: ref('dex') }] } },
      },
    });
    expect(mapPrimaryAbilityMode(raw)).toBe('any');
  });
});

describe('mapPrimaryAbilities', () => {
  it('takes the listed abilities', () => {
    expect(
      mapPrimaryAbilities(
        rawClass('x', { primary_ability: { ability_scores: [ref('dex'), ref('wis')] } }),
      ),
    ).toEqual(['dex', 'wis']);
  });

  it('takes the options of the fighter, who may use either', () => {
    expect(
      mapPrimaryAbilities(
        rawClass('x', {
          primary_ability: {
            ability_score_options: {
              from: { options: [{ item: ref('str') }, { item: ref('dex') }] },
            },
          },
        }),
      ),
    ).toEqual(['str', 'dex']);
  });

  it('refuses a class without a primary ability', () => {
    expect(() => mapPrimaryAbilities(rawClass('x', { primary_ability: {} }))).toThrow(
      'Class "x" has no primary ability',
    );
    expect(() =>
      mapPrimaryAbilities(rawClass('x', { primary_ability: { ability_scores: [] } })),
    ).toThrow('Class "x" has no primary ability');
  });
});

describe('mapProficiencies', () => {
  it('sorts armor, weapon categories, listed weapons and tools', () => {
    const found = mapProficiencies(
      withProficiencies(
        'light-armor',
        'shields',
        'simple-weapons',
        'rapiers',
        'hand-crossbows',
        'tool-thieves-tools',
        'saving-throw-str',
      ),
      weaponIds,
    );
    expect(found).toEqual({
      armor: ['light', 'shield'],
      weapons: { categories: ['simple'], weaponIds: ['rapier', 'hand-crossbow'] },
      tools: [{ itemId: 'thieves-tools' }],
    });
  });

  it.each([
    ['light-armor', ['light']],
    ['medium-armor', ['medium']],
    ['heavy-armor', ['heavy']],
    ['all-armor', ['light', 'medium', 'heavy']],
    ['shields', ['shield']],
  ])('maps the armor proficiency %s', (index, expected) => {
    expect(mapProficiencies(withProficiencies(index), weaponIds).armor).toEqual(expected);
  });

  it('does not repeat an armor category', () => {
    expect(
      mapProficiencies(withProficiencies('light-armor', 'all-armor'), weaponIds).armor,
    ).toEqual(['light', 'medium', 'heavy']);
  });

  it.each([
    ['simple-weapons', ['simple']],
    ['martial-weapons', ['martial']],
  ])('maps the weapon category %s', (index, expected) => {
    expect(mapProficiencies(withProficiencies(index), weaponIds).weapons).toEqual({
      categories: expected,
      weaponIds: [],
    });
  });

  it('does not repeat a weapon category and keeps the order of the source', () => {
    expect(
      mapProficiencies(
        withProficiencies('martial-weapons', 'simple-weapons', 'martial-weapons'),
        weaponIds,
      ).weapons.categories,
    ).toEqual(['martial', 'simple']);
  });

  it('maps the herbalism kit', () => {
    expect(mapProficiencies(withProficiencies('herbalism-kit'), weaponIds).tools).toEqual([
      { itemId: 'herbalism-kit' },
    ]);
  });

  it('refuses a saving throw the class does not have', () => {
    expect(() => mapProficiencies(withProficiencies('saving-throw-wis'), weaponIds)).toThrow(
      'Class "x" is proficient in "saving-throw-wis" but does not save with it',
    );
  });

  it.each(['longswords', 'rapier', 'whips-and-more', 'unknown'])(
    'refuses the proficiency %s',
    (index) => {
      expect(() => mapProficiencies(withProficiencies(index), weaponIds)).toThrow(
        `Class "x" has an unmapped proficiency "${index}"`,
      );
    },
  );

  it('maps a weapon by its plural only', () => {
    expect(mapProficiencies(withProficiencies('whips'), weaponIds).weapons.weaponIds).toEqual([
      'whip',
    ]);
  });
});

describe('mapSkillChoices', () => {
  it('takes the count and the skills of the choice', () => {
    expect(mapSkillChoices(rawClass('x'))).toEqual({
      count: 2,
      options: ['athletics', 'history'],
    });
  });

  it('ignores the choices of tools', () => {
    const tools = { choose: 3, from: { options: [{ item: ref('lute') }] } };
    expect(
      mapSkillChoices(
        rawClass('x', {
          proficiency_choices: [
            tools,
            { choose: 1, from: { options: [skill('stealth')] } },
            { choose: 1, from: { options: [{}] } },
          ],
        }),
      ),
    ).toEqual({ count: 1, options: ['stealth'] });
  });

  it.each([
    ['none', []],
    [
      'two',
      [
        { choose: 1, from: { options: [skill('stealth')] } },
        { choose: 1, from: { options: [skill('history')] } },
      ],
    ],
  ])('refuses %s skill choices', (_name, choices) => {
    expect(() => mapSkillChoices(rawClass('x', { proficiency_choices: choices }))).toThrow(
      'Class "x" must have exactly one skill choice',
    );
  });

  it.each([
    ['a tool', { item: ref('lute') }],
    ['a nested choice', {}],
  ])('refuses %s among the skills', (_name, option) => {
    expect(() =>
      mapSkillChoices(
        rawClass('x', {
          proficiency_choices: [{ choose: 2, from: { options: [skill('stealth'), option] } }],
        }),
      ),
    ).toThrow('Class "x" mixes skills and other options in a skill choice');
  });
});

describe('mapToolProficiencies', () => {
  const categories = {
    bard: ['musical-instruments'],
    monk: ['artisans-tools', 'musical-instruments'],
  };
  const choices = (...counts: number[]) =>
    counts.map((choose) => ({ choose, from: { options: [{ item: ref('lute') }] } }));
  const granted = [{ itemId: 'herbalism-kit' }];

  it('keeps what is granted and has no choices when the source has none', () => {
    expect(mapToolProficiencies(rawClass('druid'), granted, categories)).toEqual({
      granted,
      choices: [],
    });
  });

  it('does not share the list it is given', () => {
    expect(mapToolProficiencies(rawClass('druid'), granted, categories).granted).not.toBe(granted);
  });

  it('lets the bard pick three instruments', () => {
    const raw = rawClass('bard', {
      proficiency_choices: [{ choose: 3, from: { options: [skill('stealth')] } }, ...choices(3)],
    });
    expect(mapToolProficiencies(raw, [], categories)).toEqual({
      granted: [],
      choices: [{ count: 3, from: [{ categoryId: 'musical-instruments' }] }],
    });
  });

  it('lets the monk pick one type of artisan tools or one instrument', () => {
    const raw = rawClass('monk', {
      proficiency_choices: [
        { choose: 2, from: { options: [skill('stealth')] } },
        { choose: 1, from: { options: [{}] } },
      ],
    });
    expect(mapToolProficiencies(raw, [], categories)).toEqual({
      granted: [],
      choices: [
        {
          count: 1,
          from: [{ categoryId: 'artisans-tools' }, { categoryId: 'musical-instruments' }],
        },
      ],
    });
  });

  it('refuses a tool choice it has no categories for', () => {
    const raw = rawClass('wizard', {
      proficiency_choices: [{ choose: 2, from: { options: [skill('stealth')] } }, ...choices(1)],
    });
    expect(() => mapToolProficiencies(raw, [], categories)).toThrow(
      'Class "wizard" has an unmapped tool choice',
    );
  });
});
