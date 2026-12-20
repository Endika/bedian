import { describe, expect, it } from 'vitest';
import { ProfileError } from '../../../src/domain/rules/ProfileError';
import type {
  AbilityId,
  Armor,
  Background,
  CharacterClass,
  ClassFeature,
  ClassScoreArray,
  Effect,
  Feat,
  FeatureChoice,
  Item,
  LanguageRoll,
  LevelAdvancement,
  MagicItem,
  Monster,
  MulticlassClass,
  MulticlassProficiencies,
  Poison,
  Species,
  Spell,
  Spellcasting,
  StartingBand,
  StartingGold,
  Subclass,
  Trap,
  TravelPace,
  TravelTerrain,
  Trinket,
  Weapon,
} from '../../../src/domain/rules/RuleProfile';
import { type ProfileLayer, resolveProfile } from '../../../src/domain/rules/resolveProfile';

const gendered = (name: string) => ({ masculine: name, feminine: name, neutral: name });

const dwarf: Species = {
  id: 'dwarf',
  name: 'Dwarf',
  forms: { masculine: 'Dwarf', feminine: 'Dwarf', neutral: 'Dwarf' },
  sizes: ['medium'],
  speed: 25,
  traits: [{ id: 'darkvision', name: 'Darkvision', description: '60 ft.' }],
  spells: [],
  choices: [],
};
const elf: Species = { ...dwarf, id: 'elf', name: 'Elf', speed: 30, traits: [] };

const bagOfHolding: MagicItem = {
  id: 'bag-of-holding',
  name: 'Bag of Holding',
  category: 'wondrous-item',
  rarity: 'uncommon',
  variants: [],
  attunement: null,
  base: null,
  description: 'A bag.',
};
const vorpalSword: MagicItem = {
  ...bagOfHolding,
  id: 'vorpal-sword',
  name: 'Vorpal Sword',
  category: 'weapon',
  rarity: 'varies',
  variants: [{ id: 'vorpal-sword-1', name: 'Vorpal Sword +1', rarity: 'legendary' }],
  base: { itemIds: ['longsword'], description: null },
};
const torpor: Poison = {
  id: 'torpor',
  name: 'Torpor',
  type: 'ingested',
  cost: { currencyId: 'cp', amount: 5 },
  description: 'Poison.',
};

const wolf: Monster = {
  id: 'wolf',
  name: 'Wolf',
  sizes: ['medium', 'small'],
  type: 'beast',
  swarmSize: null,
  tags: [],
  alignment: 'unaligned',
  armorClass: 13,
  initiative: { modifier: 2, score: 12 },
  hitPoints: { average: 11, formula: '2d8 + 2' },
  speeds: [{ modeId: 'walk', metres: 12, hover: false, note: null }],
  abilities: [{ abilityId: 'str', score: 12, modifier: 1, save: 1 }],
  skills: [{ skillId: 'perception', bonus: 3 }],
  damageVulnerabilities: [{ damageTypeId: 'fire' }],
  damageResistances: [{ note: 'something' }],
  damageImmunities: [],
  conditionImmunities: [{ conditionId: 'prone', note: null }],
  gear: [],
  senses: [{ senseId: 'darkvision', metres: 18 }],
  sensesNote: null,
  passivePerception: 13,
  languages: { languageIds: ['common'], description: 'common' },
  challenge: { rating: 0.25, xp: 50, xpInLair: null },
  proficiencyBonus: 2,
  traits: [],
  actions: [],
  attacksPerAction: 1,
  bonusActions: [],
  reactions: [],
  legendaryActions: null,
};

const rope: Item = {
  id: 'rope',
  name: 'Rope',
  categories: ['adventuring-gear'],
  cost: { currencyId: 'cp', amount: 5 },
  weight: 1,
  bundleSize: 1,
};
const dice: Item = {
  id: 'dice',
  name: 'Dice',
  categories: ['gaming-sets'],
  cost: null,
  weight: null,
  bundleSize: 1,
};
const arrows: Item = {
  id: 'arrows',
  name: 'Arrows',
  categories: ['ammunition'],
  cost: null,
  weight: null,
  bundleSize: 1,
};
const longsword: Weapon = {
  id: 'longsword',
  name: 'Longsword',
  categories: ['martial-weapons'],
  cost: { currencyId: 'gp', amount: 15 },
  weight: 3,
  bundleSize: 1,
  category: 'martial',
  ranged: false,
  damage: '1d8',
  versatileDamage: '1d10',
  damageType: 'slashing',
  properties: ['versatile'],
  mastery: 'sap',
  range: { normal: 1.5, long: null },
  thrownRange: null,
  ammunition: null,
};
const chainMail: Armor = {
  id: 'chain-mail',
  name: 'Chain Mail',
  categories: ['heavy-armor'],
  cost: { currencyId: 'gp', amount: 75 },
  weight: 55,
  bundleSize: 1,
  category: 'heavy',
  baseAc: 16,
  dexCap: 0,
  strengthRequirement: 13,
  stealthDisadvantage: true,
};

const fighter: CharacterClass = {
  id: 'fighter',
  name: gendered('Fighter'),
  hitDie: 10,
  primaryAbilities: ['str', 'dex'],
  primaryAbilityMode: 'any',
  savingThrows: ['str', 'con'],
  skillChoices: { count: 2, options: ['athletics', 'perception'] },
  armorProficiencies: ['light', 'medium', 'heavy', 'shield'],
  weaponProficiencies: { categories: ['simple', 'martial'], weaponIds: ['longsword'] },
  toolProficiencies: { granted: [], choices: [] },
  startingEquipment: [
    {
      id: 'a',
      items: [
        { itemId: 'chain-mail', quantity: 1 },
        { itemId: 'longsword', quantity: 1 },
        { itemId: 'rope', quantity: 1 },
      ],
      money: { currencyId: 'gp', amount: 4 },
    },
  ],
  spellcasting: null,
  weaponMasteryByLevel: [3, 3],
  subclassLevel: 3,
  abilityScoreImprovementLevels: [4],
  progression: [],
  features: [
    {
      id: 'second-wind',
      name: 'Second Wind',
      level: 1,
      levels: [1],
      description: 'Heal.',
      languageIds: [],
      choices: [],
    },
  ],
  subclasses: [],
};
const wizardSpellcasting: Spellcasting = {
  ability: 'int',
  cantripsKnown: [3, 3],
  spellsPrepared: [4, 5],
  spellSlots: [[2], [3]],
  recoversOnShortRest: false,
};
const wizard: CharacterClass = {
  ...fighter,
  id: 'wizard',
  name: gendered('Wizard'),
  hitDie: 6,
  spellcasting: wizardSpellcasting,
};
const soldier: Background = {
  id: 'soldier',
  name: 'Soldier',
  forms: { masculine: 'Soldier', feminine: 'Soldier', neutral: 'Soldier' },
  abilityOptions: ['str', 'dex', 'con'],
  originFeat: 'tough',
  originFeatOption: null,
  skillProficiencies: ['athletics', 'perception'],
  toolProficiency: { itemId: 'dice' },
  equipment: [
    {
      id: 'a',
      items: [{ itemId: 'rope', quantity: 2 }],
      money: { currencyId: 'cp', amount: 14 },
    },
  ],
};
const guidance: Spell = {
  id: 'guidance',
  name: 'Guidance',
  level: 0,
  school: 'divination',
  classes: ['fighter'],
  castingTime: '1 action',
  range: 'Touch',
  components: { verbal: true, somatic: true, material: null },
  duration: '1 minute',
  concentration: true,
  ritual: false,
  description: 'Help.',
  higherLevel: null,
};

/** The fixture has five abilities only, so its scores are not a full record. */
const fighterScores = { str: 15, dex: 14, con: 13, int: 12, wis: 10 } as unknown as Record<
  AbilityId,
  number
>;
const fighterMulticlass: MulticlassClass = {
  classId: 'fighter',
  prerequisite: { match: 'any', abilityIds: ['str', 'dex'] },
  casterShare: null,
  proficiencies: {
    weaponCategories: ['martial'],
    armorCategories: ['shield'],
    skills: { count: 1, pool: 'class' },
    toolIds: ['dice'],
    toolChoices: { count: 1, categoryId: 'gaming-sets' },
  },
};
const hiddenPit: Trap = {
  id: 'hidden-pit',
  name: 'Hidden Pit',
  severities: [{ severity: 'moderate', minLevel: 1, maxLevel: 2 }],
  trigger: 'Step.',
  duration: 'Instant.',
  description: 'A pit.',
  countermeasures: 'Detect.',
  scaling: null,
  levelTable: null,
};
const startingBand: StartingBand = {
  minLevel: 2,
  maxLevel: 2,
  gold: { currencyId: 'gp', base: 500, dice: { count: 1, sides: 10, multiplier: 25 } },
  magicItems: [{ rarityId: 'uncommon', count: 1 }],
};
const free = {
  cantrips: null,
  prepared: null,
  bonusCantrips: null,
  fightingStyles: 0,
  choices: {},
};

const gameTables = {
  abilityScoreGeneration: {
    standardArray: [15, 14, 13, 12, 10],
    random: { rolls: 5, dice: 4, sides: 6, keepHighest: 3, description: 'Roll.' },
    pointBuy: { budget: 27, costs: [{ score: 8, cost: 0 }] },
    standardArrayByClass: [{ classId: 'fighter', scores: fighterScores }],
  },
  languageTables: {
    standard: {
      sides: 2,
      knownByAllId: 'common',
      chosenCount: 1,
      rows: [
        { minRoll: 1, maxRoll: 1, languageId: 'common' },
        { minRoll: 2, maxRoll: 2, languageId: 'common' },
      ],
    },
  },
  levelAdvancement: {
    levelOneHitPoints: { fighter: 10 },
    fixedHitPoints: { fighter: 6 },
    steps: [{ id: 'choose', name: 'Choose', description: 'A class.' }],
    spellbooks: {},
    replacements: { fighter: free },
    meleeMasteryClassIds: [],
  },
  startingAtHigherLevels: [startingBand],
  multiclassing: {
    minimumScore: 13,
    classes: [fighterMulticlass],
    casterSpellSlots: [
      [2, 0, 0, 0, 0, 0, 0, 0, 0],
      [3, 0, 0, 0, 0, 0, 0, 0, 0],
    ],
  },
  travel: {
    paces: [
      {
        id: 'normal',
        name: 'Normal',
        metresPerMinute: 90,
        kilometresPerHour: 4.5,
        kilometresPerDay: 36,
        effects: [{ mode: 'disadvantage', skillIds: ['perception'] }],
      },
    ],
    terrains: [
      {
        id: 'forest',
        name: 'Forest',
        maxPaceId: 'normal',
        encounterDistance: { count: 2, sides: 8, metresPerDie: 3 },
        foragingDc: 10,
        navigationDc: 15,
        searchDc: 15,
        note: null,
      },
      {
        id: 'sea',
        name: 'Sea',
        maxPaceId: null,
        encounterDistance: { count: 6, sides: 6, metresPerDie: 3 },
        foragingDc: 15,
        navigationDc: 10,
        searchDc: 15,
        note: 'By vehicle.',
      },
    ],
  },
  encounterXpBudget: [
    { low: 50, moderate: 75, high: 100 },
    { low: 100, moderate: 150, high: 200 },
  ],
  abbreviations: [{ id: 'ac', abbreviation: 'CA', meaning: 'Armor class' }],
  trinkets: [{ id: '1', roll: 1, description: 'A stone.' }],
  alignments: [{ id: 'neutral', name: 'Neutral' }],
  traps: [hiddenPit],
  effects: [],
} satisfies ProfileLayer;

/** The tables that list every class, for a layer that adds the wizard. */
const wizardTables = {
  abilityScoreGeneration: {
    ...gameTables.abilityScoreGeneration,
    standardArrayByClass: [
      ...gameTables.abilityScoreGeneration.standardArrayByClass,
      { classId: 'wizard', scores: fighterScores },
    ],
  },
  levelAdvancement: {
    ...gameTables.levelAdvancement,
    levelOneHitPoints: { fighter: 10, wizard: 6 },
    fixedHitPoints: { fighter: 6, wizard: 4 },
    replacements: { fighter: free, wizard: free },
  },
  multiclassing: {
    ...gameTables.multiclassing,
    classes: [fighterMulticlass, { ...fighterMulticlass, classId: 'wizard' }],
  },
} satisfies ProfileLayer;

/** The tables that have a row per level, for a layer that changes the maximum level. */
const levelTables = (maxLevel: number) =>
  ({
    maxLevel,
    xpByLevel: Array.from({ length: maxLevel }, (_, index) => index * 100),
    proficiencyBonusByLevel: Array.from({ length: maxLevel }, () => 2),
    startingAtHigherLevels: maxLevel === 1 ? [] : [{ ...startingBand, maxLevel }],
    multiclassing: {
      ...gameTables.multiclassing,
      casterSpellSlots: Array.from({ length: maxLevel }, () => [2, 0, 0, 0, 0, 0, 0, 0, 0]),
    },
    encounterXpBudget: Array.from({ length: maxLevel }, () => ({
      low: 50,
      moderate: 75,
      high: 100,
    })),
  }) satisfies ProfileLayer;

const effectsNamingCha: Effect[] = [
  { kind: 'unarmored-ac', abilities: ['cha'], allowsShield: true },
  { kind: 'ability-increase', abilities: ['str', 'cha'], value: 4, max: 25 },
  { kind: 'save-proficiency', abilities: ['cha'] },
  { kind: 'save-bonus', ability: 'cha', minimum: 1 },
  { kind: 'skill-bonus', skillIds: ['perception'], ability: 'cha', minimum: 1 },
];

const baseLayer: ProfileLayer = {
  id: 'fixture',
  name: 'Fixture',
  mechanicsId: 'fixture',
  baseCurrencyId: 'cp',
  maxLevel: 2,
  xpByLevel: [0, 300],
  proficiencyBonusByLevel: [2, 2],
  ...gameTables,
  abilities: ['str', 'dex', 'con', 'int', 'wis'].map((id) => ({
    id: id as 'str',
    name: id,
    abbreviation: id.toUpperCase(),
  })),
  skills: [
    { id: 'athletics', name: 'Athletics', ability: 'str' },
    { id: 'perception', name: 'Perception', ability: 'wis' },
  ],
  species: [dwarf, elf],
  backgrounds: [soldier],
  classes: [fighter],
  languages: [{ id: 'common', name: 'Common', rare: false }],
  feats: [
    {
      id: 'tough',
      name: 'Tough',
      category: 'origin',
      prerequisite: null,
      repeatable: false,
      abilityIncrease: null,
      choices: null,
      description: 'HP.',
    },
  ],
  spells: [guidance],
  spellSchools: [{ id: 'divination', name: 'Divination' }],
  magicItems: [bagOfHolding, vorpalSword],
  magicItemCategories: [
    { id: 'wondrous-item', name: 'Wondrous item' },
    { id: 'weapon', name: 'Weapon' },
  ],
  magicItemRarities: [
    { id: 'uncommon', name: 'Uncommon' },
    { id: 'legendary', name: 'Legendary' },
    { id: 'varies', name: 'Varies' },
  ],
  damageTypes: [{ id: 'fire', name: 'Fire', examples: 'Flames.' }],
  conditions: [{ id: 'prone', name: 'Prone', description: 'On the ground.' }],
  ruleEntries: [
    { id: 'condition', name: 'Condition', tag: null, seeAlso: ['prone'], description: 'A state.' },
    { id: 'prone', name: 'Prone', tag: 'condition', seeAlso: [], description: 'On the ground.' },
  ],
  ruleSections: [
    { id: 'combat', name: 'Combat', parentId: null, sidebar: false, description: 'Fighting.' },
    {
      id: 'combat-cover',
      name: 'Cover',
      parentId: 'combat',
      sidebar: true,
      description: 'Hiding.',
    },
  ],
  creatureTypes: [{ id: 'beast', name: 'Beast' }],
  creatureSizes: [
    { id: 'tiny', name: 'Tiny' },
    { id: 'small', name: 'Small' },
    { id: 'medium', name: 'Medium' },
  ],
  speedModes: [{ id: 'walk', name: 'Walk' }],
  senses: [{ id: 'darkvision', name: 'Darkvision' }],
  monsters: [wolf],
  poisons: [torpor],
  poisonTypes: [{ id: 'ingested', name: 'Ingested' }],
  weapons: [longsword],
  armors: [chainMail],
  items: [rope, dice, arrows],
  itemCategories: [
    'adventuring-gear',
    'gaming-sets',
    'ammunition',
    'martial-weapons',
    'heavy-armor',
  ].map((id) => ({ id, name: id })),
  weaponProperties: [{ id: 'versatile', name: 'Versatile', description: 'One or two hands.' }],
  weaponMasteries: [{ id: 'sap', name: 'Sap', description: 'Disadvantage.' }],
  currencies: [
    { id: 'cp', name: 'Copper', abbreviation: 'cp', valueInBase: 1 },
    { id: 'gp', name: 'Gold', abbreviation: 'gp', valueInBase: 100 },
  ],
};

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    for (const child of Object.values(value)) {
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}

function expectProfileError(fn: () => unknown, message: string): void {
  expect(fn).toThrow(ProfileError);
  expect(fn).toThrow(message);
}

const without = (key: string): ProfileLayer => {
  const { [key as keyof ProfileLayer]: _omitted, ...rest } = baseLayer;
  return rest;
};

describe('resolveProfile', () => {
  it('resolves a lone base layer to the same content', () => {
    expect(resolveProfile([baseLayer])).toEqual(baseLayer);
  });

  it('lets a house layer rename a currency and keep the rest', () => {
    const house: ProfileLayer = {
      id: 'house',
      currencies: [{ id: 'gp', name: 'Coronas', abbreviation: 'co', valueInBase: 100 }],
    };
    const profile = resolveProfile([baseLayer, house]);
    expect(profile.id).toBe('house');
    expect(profile.name).toBe('Fixture');
    expect(profile.baseCurrencyId).toBe('cp');
    expect(profile.currencies).toEqual([
      { id: 'cp', name: 'Copper', abbreviation: 'cp', valueInBase: 1 },
      { id: 'gp', name: 'Coronas', abbreviation: 'co', valueInBase: 100 },
    ]);
    const currencyIds = profile.currencies.map((c) => c.id);
    expect(currencyIds).toContain(profile.armors[0]?.cost?.currencyId);
    expect(currencyIds).toContain(profile.classes[0]?.startingEquipment[0]?.money?.currencyId);
    expect(profile.species).toEqual([dwarf, elf]);
    expect(profile.xpByLevel).toEqual([0, 300]);
  });

  it('lets a house layer swap the base currency', () => {
    const profile = resolveProfile([
      baseWithoutCopperCosts(),
      { baseCurrencyId: 'gp', currencies: [{ id: 'cp', remove: true }] },
    ]);
    expect(profile.baseCurrencyId).toBe('gp');
    expect(profile.currencies).toEqual([
      { id: 'gp', name: 'Gold', abbreviation: 'gp', valueInBase: 100 },
    ]);
  });

  it('removes a species', () => {
    const profile = resolveProfile([baseLayer, { species: [{ id: 'dwarf', remove: true }] }]);
    expect(profile.species).toEqual([elf]);
  });

  it('adds a class after the existing ones', () => {
    const profile = resolveProfile([baseLayer, { classes: [wizard], ...wizardTables }]);
    expect(profile.classes).toEqual([fighter, wizard]);
  });

  it('replaces an existing item whole, without merging fields', () => {
    const stub: Species = {
      id: 'dwarf',
      name: 'Duergar',
      forms: { masculine: 'Duergar', feminine: 'Duergar', neutral: 'Duergar' },
      sizes: ['small'],
      speed: 20,
      traits: [],
      spells: [],
      choices: [],
    };
    const profile = resolveProfile([baseLayer, { species: [stub] }]);
    expect(profile.species).toEqual([stub, elf]);
  });

  it('applies the operations of one layer in order', () => {
    const profile = resolveProfile([
      baseLayer,
      {
        species: [
          { id: 'dwarf', remove: true },
          { ...dwarf, name: 'Back again' },
        ],
      },
    ]);
    expect(profile.species).toEqual([elf, { ...dwarf, name: 'Back again' }]);
  });

  it('treats an empty layer as no change', () => {
    expect(resolveProfile([baseLayer, {}])).toEqual(resolveProfile([baseLayer]));
    expect(resolveProfile([baseLayer, { species: [] }])).toEqual(baseLayer);
  });

  it('lets the later layer win', () => {
    const first: ProfileLayer = {
      name: 'First',
      ...levelTables(3),
      classes: [{ ...fighter, weaponMasteryByLevel: [3, 3, 3] }],
    };
    const second: ProfileLayer = { name: 'Second' };
    expect(resolveProfile([baseLayer, first, second]).name).toBe('Second');
    expect(resolveProfile([baseLayer, second, first]).name).toBe('First');
    expect(resolveProfile([baseLayer, first, second]).maxLevel).toBe(3);
  });

  it('does not mutate its inputs', () => {
    const layers = deepFreeze([
      structuredClone(baseLayer),
      {
        name: 'House',
        species: [{ id: 'dwarf', remove: true }],
        classes: [wizard],
        ...wizardTables,
      } satisfies ProfileLayer,
    ]);
    const snapshot = structuredClone(layers);
    const first = resolveProfile(layers);
    expect(layers).toEqual(snapshot);
    expect(resolveProfile(layers)).toEqual(first);
  });

  it('accepts a single-level profile', () => {
    const profile = resolveProfile([baseLayer, levelTables(1)]);
    expect(profile.maxLevel).toBe(1);
    expect(profile.xpByLevel).toEqual([0]);
  });

  describe('operations', () => {
    it('throws when removing an unknown id', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { species: [{ id: 'orc', remove: true }] }]),
        'layers[1] (species) removes unknown id "orc"',
      );
    });

    it('throws when a layer removes the same id twice', () => {
      expectProfileError(
        () =>
          resolveProfile([
            baseLayer,
            {
              species: [
                { id: 'elf', remove: true },
                { id: 'elf', remove: true },
              ],
            },
          ]),
        'layers[1] (species) removes unknown id "elf"',
      );
    });

    it('throws when a layer defines the same id twice', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { species: [dwarf, dwarf] }]),
        'layers[1] (species) defines id "dwarf" twice',
      );
      expectProfileError(
        () => resolveProfile([{ ...baseLayer, species: [dwarf, elf, { ...elf, speed: 1 }] }]),
        'layers[0] (species) defines id "elf" twice',
      );
    });

    it('allows the same id again in a later layer', () => {
      const profile = resolveProfile([
        baseLayer,
        { species: [{ ...dwarf, speed: 1 }] },
        { species: [{ ...dwarf, speed: 2 }] },
      ]);
      expect(profile.species.map((s) => s.speed)).toEqual([2, 30]);
    });

    it('allows removing and adding the same id in one layer', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          species: [
            { id: 'elf', remove: true },
            { ...elf, speed: 40 },
          ],
        },
      ]);
      expect(profile.species.map((s) => s.speed)).toEqual([25, 40]);
    });

    it('allows adding, removing and adding again in one layer', () => {
      const orc: Species = { ...elf, id: 'orc' };
      const profile = resolveProfile([
        baseLayer,
        { species: [orc, { id: 'orc', remove: true }, { ...orc, speed: 35 }] },
      ]);
      expect(profile.species.map((s) => s.id)).toEqual(['dwarf', 'elf', 'orc']);
      expect(profile.species[2]?.speed).toBe(35);
    });

    it('throws when the base layer removes something', () => {
      expectProfileError(
        () => resolveProfile([{ ...baseLayer, species: [{ id: 'dwarf', remove: true }] }]),
        'layers[0] (species) removes unknown id "dwarf"',
      );
    });
  });

  describe('base layer', () => {
    it('throws when there are no layers', () => {
      expectProfileError(
        () => resolveProfile([]),
        'At least one layer (the base profile) is required',
      );
    });

    it.each(Object.keys(baseLayer))('throws when the base layer lacks %s', (key) => {
      expectProfileError(
        () => resolveProfile([without(key)]),
        `The base layer is incomplete: missing "${key}"`,
      );
    });

    it('does not accept a partial layer completed by a later one', () => {
      expectProfileError(
        () => resolveProfile([{ name: 'Partial' }, baseLayer]),
        'The base layer is incomplete',
      );
    });
  });

  describe('consistency', () => {
    it.each([0, 1.5, -1])('rejects maxLevel %s', (maxLevel) => {
      expectProfileError(
        () => resolveProfile([baseLayer, { maxLevel }]),
        'maxLevel must be a positive integer',
      );
    });

    it('rejects a table that does not cover every level', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { xpByLevel: [0] }]),
        'xpByLevel must have one entry per level (2)',
      );
      expectProfileError(
        () => resolveProfile([baseLayer, { proficiencyBonusByLevel: [2, 2, 3] }]),
        'proficiencyBonusByLevel must have one entry per level (2)',
      );
    });

    it('rejects a base currency that does not exist', () => {
      expectProfileError(
        () => resolveProfile([baseLayer, { baseCurrencyId: 'crown' }]),
        'baseCurrencyId "crown" is not a known currency',
      );
    });

    it.each([
      ['weaponMasteryByLevel', { weaponMasteryByLevel: [3] }, 'wizard'],
      [
        'spellcasting.cantripsKnown',
        { spellcasting: { ...wizardSpellcasting, cantripsKnown: [3] } },
        'wizard',
      ],
      [
        'spellcasting.spellsPrepared',
        { spellcasting: { ...wizardSpellcasting, spellsPrepared: [4] } },
        'wizard',
      ],
      [
        'spellcasting.spellSlots',
        { spellcasting: { ...wizardSpellcasting, spellSlots: [[2]] } },
        'wizard',
      ],
    ])('rejects a class with a short %s table', (name, patch, id) => {
      expectProfileError(
        () => resolveProfile([baseLayer, { classes: [{ ...wizard, ...patch }] }]),
        `class "${id}" ${name} needs at least 2 entries`,
      );
    });

    it('rejects a progression column that does not cover every level', () => {
      expectProfileError(
        () =>
          resolveProfile([
            baseLayer,
            {
              classes: [
                {
                  ...fighter,
                  progression: [{ id: 'rage', name: 'Rage', unit: 'count', values: [2] }],
                },
              ],
            },
          ]),
        'class "fighter" progression "rage" needs at least 2 entries',
      );
    });

    it('accepts class tables longer than maxLevel', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          ...wizardTables,
          classes: [
            {
              ...wizard,
              weaponMasteryByLevel: [3, 3, 3],
              progression: [{ id: 'rage', name: 'Rage', unit: 'count', values: [2, 2, 3] }],
            },
          ],
        },
      ]);
      expect(profile.classes).toHaveLength(2);
    });
  });

  describe('references', () => {
    it('accepts a pack that holds items the profile has', () => {
      const pack = { ...rope, id: 'pack', contents: [{ itemId: 'rope', quantity: 2 }] };
      expect(() => resolveProfile([baseLayer, { items: [pack] }])).not.toThrow();
    });

    const currency = { currencyId: 'sp', amount: 1 };
    it.each<[string, ProfileLayer, string]>([
      [
        'skill ability',
        { skills: [{ id: 'athletics', name: 'A', ability: 'cha' }] },
        'skill "athletics" references unknown ability "cha"',
      ],
      [
        'item cost',
        { items: [{ ...rope, cost: currency }] },
        'item "rope" references unknown currency "sp"',
      ],
      [
        'item contents',
        { items: [{ ...rope, contents: [{ itemId: 'x', quantity: 1 }] }] },
        'item "rope" references unknown item "x"',
      ],
      [
        'weapon cost',
        { weapons: [{ ...longsword, cost: currency }] },
        'weapon "longsword" references unknown currency "sp"',
      ],
      [
        'armor cost',
        { armors: [{ ...chainMail, cost: currency }] },
        'armor "chain-mail" references unknown currency "sp"',
      ],
      [
        'background feat',
        { backgrounds: [{ ...soldier, originFeat: 'x' }] },
        'background "soldier" references unknown feat "x"',
      ],
      [
        'background ability',
        { backgrounds: [{ ...soldier, abilityOptions: ['str', 'dex', 'cha'] }] },
        'background "soldier" references unknown ability "cha"',
      ],
      [
        'background skill',
        { backgrounds: [{ ...soldier, skillProficiencies: ['athletics', 'x'] }] },
        'background "soldier" references unknown skill "x"',
      ],
      [
        'background item',
        {
          backgrounds: [
            {
              ...soldier,
              equipment: [{ id: 'a', items: [{ itemId: 'x', quantity: 1 }], money: null }],
            },
          ],
        },
        'background "soldier" references unknown item "x"',
      ],
      [
        'background money',
        { backgrounds: [{ ...soldier, equipment: [{ id: 'a', items: [], money: currency }] }] },
        'background "soldier" references unknown currency "sp"',
      ],
      [
        'item category',
        { items: [{ ...rope, categories: ['x'] }] },
        'item "rope" references unknown category "x"',
      ],
      [
        'weapon category',
        { weapons: [{ ...longsword, categories: ['x'] }] },
        'weapon "longsword" references unknown category "x"',
      ],
      [
        'armor category',
        { armors: [{ ...chainMail, categories: ['x'] }] },
        'armor "chain-mail" references unknown category "x"',
      ],
      [
        'weapon property',
        { weapons: [{ ...longsword, properties: ['versatile', 'x'] }] },
        'weapon "longsword" references unknown weaponProperty "x"',
      ],
      [
        'weapon mastery',
        { weapons: [{ ...longsword, mastery: 'vex' }] },
        'weapon "longsword" references unknown weaponMastery "vex"',
      ],
      [
        'background tool',
        { backgrounds: [{ ...soldier, toolProficiency: { itemId: 'x' } }] },
        'background "soldier" references unknown item "x"',
      ],
      [
        'background tool category',
        { backgrounds: [{ ...soldier, toolProficiency: { categoryId: 'x' } }] },
        'background "soldier" references unknown category "x"',
      ],
      [
        'background item category',
        {
          backgrounds: [
            {
              ...soldier,
              equipment: [{ id: 'a', items: [{ categoryId: 'x', quantity: 1 }], money: null }],
            },
          ],
        },
        'background "soldier" references unknown category "x"',
      ],
      [
        'background feat option',
        { backgrounds: [{ ...soldier, originFeatOption: 'ghost' }] },
        'background "soldier" references unknown class "ghost"',
      ],
      [
        'weapon ammunition',
        { weapons: [{ ...longsword, ammunition: 'x' }] },
        'weapon "longsword" references unknown item "x"',
      ],
      [
        'species skill choice',
        {
          species: [
            { ...dwarf, choices: [{ kind: 'skill', id: 'c', name: 'C', skillIds: ['x'] }] },
          ],
        },
        'species "dwarf" references unknown skill "x"',
      ],
      [
        'feat prerequisite ability',
        {
          feats: [
            {
              id: 'tough',
              name: 'Tough',
              category: 'origin',
              prerequisite: {
                minLevel: null,
                abilityScore: { abilities: ['str', 'cha'], minimum: 13 },
                featureId: null,
              },
              repeatable: false,
              abilityIncrease: null,
              choices: null,
              description: 'HP.',
            },
          ],
        },
        'feat "tough" references unknown ability "cha"',
      ],
      [
        'class primary ability',
        { classes: [{ ...fighter, primaryAbilities: ['cha'] }] },
        'class "fighter" references unknown ability "cha"',
      ],
      [
        'class saving throw',
        { classes: [{ ...fighter, savingThrows: ['str', 'cha'] }] },
        'class "fighter" references unknown ability "cha"',
      ],
      ...effectsNamingCha.map((effect): [string, ProfileLayer, string] => [
        `an effect of kind ${effect.kind}`,
        { effects: [{ id: 'darkvision', effects: [effect] }] },
        'effects of "darkvision" references unknown ability "cha"',
      ]),
      [
        'class spellcasting ability',
        { classes: [{ ...wizard, spellcasting: { ...wizardSpellcasting, ability: 'cha' } }] },
        'class "wizard" references unknown ability "cha"',
      ],
      [
        'class skill option',
        { classes: [{ ...fighter, skillChoices: { count: 1, options: ['x'] } }] },
        'class "fighter" references unknown skill "x"',
      ],
      [
        'class weapon',
        {
          classes: [{ ...fighter, weaponProficiencies: { categories: [], weaponIds: ['x'] } }],
        },
        'class "fighter" references unknown weapon "x"',
      ],
      [
        'class item',
        {
          classes: [
            {
              ...fighter,
              startingEquipment: [{ id: 'a', items: [{ itemId: 'x', quantity: 1 }], money: null }],
            },
          ],
        },
        'class "fighter" references unknown item "x"',
      ],
      [
        'class money',
        { classes: [{ ...fighter, startingEquipment: [{ id: 'a', items: [], money: currency }] }] },
        'class "fighter" references unknown currency "sp"',
      ],
      [
        'magic item category',
        { magicItems: [{ ...bagOfHolding, category: 'ring' }] },
        'magic item "bag-of-holding" references unknown magicItemCategory "ring"',
      ],
      [
        'magic item rarity',
        { magicItems: [{ ...bagOfHolding, rarity: 'rare' }] },
        'magic item "bag-of-holding" references unknown magicItemRarity "rare"',
      ],
      [
        'magic item variant rarity',
        {
          magicItems: [
            { ...vorpalSword, variants: [{ id: 'v', name: 'V', rarity: 'artifact' as const }] },
          ],
        },
        'magic item "vorpal-sword" variant "v" references unknown magicItemRarity "artifact"',
      ],
      [
        'magic item base',
        {
          magicItems: [
            { ...vorpalSword, base: { itemIds: ['longsword', 'lance'], description: null } },
          ],
        },
        'magic item "vorpal-sword" references unknown item "lance"',
      ],
      [
        'poison type',
        { poisons: [{ ...torpor, type: 'inhaled' as const }] },
        'poison "torpor" references unknown poisonType "inhaled"',
      ],
      [
        'poison currency',
        { poisons: [{ ...torpor, cost: { currencyId: 'sp', amount: 1 } }] },
        'poison "torpor" references unknown currency "sp"',
      ],
      [
        'monster size',
        { monsters: [{ ...wolf, sizes: ['huge'] }] },
        'monster "wolf" references unknown creatureSize "huge"',
      ],
      [
        'monster swarm size',
        { monsters: [{ ...wolf, swarmSize: 'huge' }] },
        'monster "wolf" references unknown creatureSize "huge"',
      ],
      [
        'monster type',
        { monsters: [{ ...wolf, type: 'ooze' }] },
        'monster "wolf" references unknown creatureType "ooze"',
      ],
      [
        'monster speed',
        {
          monsters: [{ ...wolf, speeds: [{ modeId: 'fly', metres: 1, hover: false, note: null }] }],
        },
        'monster "wolf" references unknown speedMode "fly"',
      ],
      [
        'monster ability',
        {
          monsters: [
            {
              ...wolf,
              abilities: [{ abilityId: 'luck' as never, score: 1, modifier: 0, save: 0 }],
            },
          ],
        },
        'monster "wolf" references unknown ability "luck"',
      ],
      [
        'monster skill',
        { monsters: [{ ...wolf, skills: [{ skillId: 'juggling', bonus: 1 }] }] },
        'monster "wolf" references unknown skill "juggling"',
      ],
      [
        'monster vulnerability',
        { monsters: [{ ...wolf, damageVulnerabilities: [{ damageTypeId: 'acid' }] }] },
        'monster "wolf" references unknown damageType "acid"',
      ],
      [
        'monster resistance',
        { monsters: [{ ...wolf, damageResistances: [{ damageTypeId: 'acid' }] }] },
        'monster "wolf" references unknown damageType "acid"',
      ],
      [
        'monster immunity',
        { monsters: [{ ...wolf, damageImmunities: [{ damageTypeId: 'acid' }] }] },
        'monster "wolf" references unknown damageType "acid"',
      ],
      [
        'monster condition',
        { monsters: [{ ...wolf, conditionImmunities: [{ conditionId: 'bored', note: null }] }] },
        'monster "wolf" references unknown condition "bored"',
      ],
      [
        'rule entry tag',
        {
          ruleEntries: [
            { id: 'prone', name: 'Prone', tag: 'hazard', seeAlso: [], description: 'x' },
          ],
        },
        'rule entry "prone" references unknown ruleEntry "hazard"',
      ],
      [
        'rule entry link',
        {
          ruleEntries: [
            { id: 'prone', name: 'Prone', tag: null, seeAlso: ['standing'], description: 'x' },
          ],
        },
        'rule entry "prone" references unknown ruleEntry "standing"',
      ],
      [
        'rule section parent',
        {
          ruleSections: [
            {
              id: 'combat-cover',
              name: 'Cover',
              parentId: 'war',
              sidebar: false,
              description: 'x',
            },
          ],
        },
        'rule section "combat-cover" references unknown ruleSection "war"',
      ],
      [
        'monster sense',
        { monsters: [{ ...wolf, senses: [{ senseId: 'xray', metres: 1 }] }] },
        'monster "wolf" references unknown sense "xray"',
      ],
      [
        'monster language',
        {
          monsters: [{ ...wolf, languages: { languageIds: ['elvish'], description: 'x' } }],
        },
        'monster "wolf" references unknown language "elvish"',
      ],
      [
        'spell class',
        { spells: [{ ...guidance, classes: ['fighter', 'ghost'] }] },
        'spell "guidance" references unknown class "ghost"',
      ],
      [
        'spell school',
        { spells: [{ ...guidance, school: 'evocation' }] },
        'spell "guidance" references unknown spellSchool "evocation"',
      ],
      [
        'removed spell school',
        { spellSchools: [{ id: 'divination', remove: true }] },
        'spell "guidance" references unknown spellSchool "divination"',
      ],
      [
        'species spell',
        { species: [{ ...dwarf, spells: [{ level: 1, spellId: 'x' }] }] },
        'species "dwarf" references unknown spell "x"',
      ],
      [
        'lineage spell',
        {
          species: [
            {
              ...dwarf,
              choices: [
                {
                  kind: 'lineage',
                  id: 'l',
                  name: 'L',
                  options: [
                    { id: 'o', name: 'O', description: 'O.', spells: [{ level: 3, spellId: 'x' }] },
                  ],
                },
              ],
            },
          ],
        },
        'species "dwarf" lineage "o" references unknown spell "x"',
      ],
      [
        'removed currency',
        { currencies: [{ id: 'gp', remove: true }] },
        'weapon "longsword" references unknown currency "gp"',
      ],
      [
        'removed feat',
        { feats: [{ id: 'tough', remove: true }] },
        'background "soldier" references unknown feat "tough"',
      ],
      [
        'removed item',
        { items: [{ id: 'rope', remove: true }] },
        'background "soldier" references unknown item "rope"',
      ],
      [
        'removed weapon',
        { weapons: [{ id: 'longsword', remove: true }] },
        'class "fighter" references unknown weapon "longsword"',
      ],
      [
        'removed class',
        { classes: [{ id: 'fighter', remove: true }] },
        'spell "guidance" references unknown class "fighter"',
      ],
      [
        'removed skill',
        { skills: [{ id: 'perception', remove: true }] },
        'background "soldier" references unknown skill "perception"',
      ],
      [
        'removed ability',
        { abilities: [{ id: 'wis', remove: true }] },
        'skill "perception" references unknown ability "wis"',
      ],
    ])('throws on a dangling reference: %s', (_name, layer, message) => {
      expectProfileError(() => resolveProfile([baseLayer, layer]), message);
    });

    it('accepts references to weapons and armors as equipment items', () => {
      expect(() => resolveProfile([baseLayer])).not.toThrow();
    });

    it('accepts a class and its spell added in the same layer', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          classes: [wizard],
          ...wizardTables,
          spells: [{ ...guidance, id: 'light', classes: ['wizard'] }],
        },
      ]);
      expect(profile.spells.map((s) => s.id)).toEqual(['guidance', 'light']);
    });

    it('accepts the references that exist, in every shape', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          ...wizardTables,
          weapons: [{ ...longsword, ammunition: 'arrows' }],
          species: [
            {
              ...dwarf,
              choices: [
                { kind: 'skill', id: 'c', name: 'C', skillIds: ['athletics'] },
                { kind: 'feat', id: 'f', name: 'F', category: 'origin' },
                {
                  kind: 'lineage',
                  id: 'l',
                  name: 'L',
                  options: [
                    {
                      id: 'o',
                      name: 'O',
                      description: 'O.',
                      spells: [{ level: 3, spellId: 'guidance' }],
                    },
                  ],
                },
              ],
              spells: [{ level: 1, spellId: 'guidance' }],
            },
          ],
          classes: [wizard],
          backgrounds: [
            {
              ...soldier,
              originFeatOption: 'wizard',
              toolProficiency: { categoryId: 'gaming-sets' },
              equipment: [
                {
                  id: 'a',
                  items: [{ categoryId: 'adventuring-gear', quantity: 1, note: 'any' }],
                  money: null,
                },
              ],
            },
          ],
          feats: [
            {
              id: 'tough',
              name: 'Tough',
              category: 'origin',
              prerequisite: {
                minLevel: 4,
                abilityScore: { abilities: ['str', 'dex'], minimum: 13 },
                featureId: 'fighting-style',
              },
              repeatable: true,
              abilityIncrease: null,
              choices: null,
              description: 'HP.',
            },
          ],
        },
      ]);
      expect(profile.weapons[0]?.ammunition).toBe('arrows');
    });

    it('accepts a weapon without mastery', () => {
      const profile = resolveProfile([baseLayer, { weapons: [{ ...longsword, mastery: null }] }]);
      expect(profile.weapons[0]?.mastery).toBeNull();
    });

    it('accepts a null cost and null money', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          items: [{ ...rope, cost: null }],
          classes: [{ ...fighter, startingEquipment: [{ id: 'a', items: [], money: null }] }],
        },
      ]);
      expect(profile.items[0]?.cost).toBeNull();
    });
  });

  describe('class content', () => {
    const progression = [{ id: 'rage', name: 'Rage', unit: 'count' as const, values: [2, 2] }];
    const feature = fighter.features[0] as ClassFeature;
    const withChoice = (choice: FeatureChoice): ProfileLayer => ({
      classes: [{ ...fighter, progression, features: [{ ...feature, choices: [choice] }] }],
    });
    const subclassOf = (overrides: Partial<Subclass>): ProfileLayer => ({
      classes: [
        {
          ...fighter,
          progression,
          subclasses: [
            {
              id: 'champion',
              name: gendered('Champion'),
              features: [],
              alwaysPreparedSpells: [],
              ...overrides,
            },
          ],
        },
      ],
    });
    const options = (
      countProgressionId: string | null,
    ): Extract<FeatureChoice, { kind: 'options' }> => ({
      kind: 'options',
      id: 'order',
      count: 1,
      countProgressionId,
      options: [{ id: 'a', name: 'A', description: 'A.' }],
    });

    it.each<[string, ProfileLayer, string]>([
      [
        'granted tool',
        {
          classes: [{ ...fighter, toolProficiencies: { granted: [{ itemId: 'x' }], choices: [] } }],
        },
        'class "fighter" references unknown item "x"',
      ],
      [
        'tool choice category',
        {
          classes: [
            {
              ...fighter,
              toolProficiencies: {
                granted: [],
                choices: [{ count: 1, from: [{ itemId: 'dice' }, { categoryId: 'x' }] }],
              },
            },
          ],
        },
        'class "fighter" references unknown category "x"',
      ],
      [
        'skill of an expertise choice',
        withChoice({
          kind: 'skill',
          id: 'expertise',
          count: 1,
          pool: { source: 'proficient', skillIds: ['athletics', 'x'] },
        }),
        'class "fighter" feature "second-wind" references unknown skill "x"',
      ],
      [
        'skill of a class skill pool',
        withChoice({
          kind: 'skill',
          id: 'skill',
          count: 1,
          pool: { source: 'class-skills', skillIds: ['x'] },
        }),
        'class "fighter" feature "second-wind" references unknown skill "x"',
      ],
      [
        'prerequisite option',
        withChoice({
          ...options(null),
          options: [
            { id: 'a', name: 'A', description: 'A.', prerequisite: { level: 5, optionId: 'x' } },
          ],
        }),
        'class "fighter" feature "second-wind" references unknown option "x"',
      ],
      [
        'terrain of always prepared spells',
        subclassOf({
          features: [{ ...feature, id: 'f', choices: [options(null)] }],
          alwaysPreparedSpells: [{ level: 3, optionId: 'x', spellIds: [] }],
        }),
        'class "fighter" subclass "champion" references unknown option "x"',
      ],
      [
        'progression of an options choice',
        withChoice(options('x')),
        'class "fighter" feature "second-wind" references unknown progression "x"',
      ],
      [
        'progression of a subclass feature choice',
        subclassOf({ features: [{ ...feature, id: 'f', choices: [options('x')] }] }),
        'class "fighter" subclass "champion" feature "f" references unknown progression "x"',
      ],
      [
        'always prepared spell',
        subclassOf({ alwaysPreparedSpells: [{ level: 3, spellIds: ['guidance', 'x'] }] }),
        'class "fighter" subclass "champion" references unknown spell "x"',
      ],
      [
        'removed spell',
        {
          ...subclassOf({ alwaysPreparedSpells: [{ level: 3, spellIds: ['guidance'] }] }),
          spells: [{ id: 'guidance', remove: true }],
        },
        'class "fighter" subclass "champion" references unknown spell "guidance"',
      ],
    ])('throws on a dangling reference: %s', (_name, layer, message) => {
      expectProfileError(() => resolveProfile([baseLayer, layer]), message);
    });

    it('accepts the tool proficiencies and the tool of the starting equipment', () => {
      const profile = resolveProfile([
        baseLayer,
        {
          classes: [
            {
              ...fighter,
              toolProficiencies: {
                granted: [{ itemId: 'dice' }],
                choices: [{ count: 1, from: [{ categoryId: 'gaming-sets' }, { itemId: 'rope' }] }],
              },
              startingEquipment: [
                {
                  id: 'a',
                  items: [
                    { chosenTool: true, quantity: 1 },
                    { itemId: 'rope', quantity: 1 },
                  ],
                  money: null,
                },
              ],
            },
          ],
        },
      ]);
      expect(profile.classes[0]?.startingEquipment[0]?.items[0]).toEqual({
        chosenTool: true,
        quantity: 1,
      });
    });

    it('accepts the choices whose references exist, in every shape', () => {
      const choices: FeatureChoice[] = [
        { kind: 'skill', id: 's1', count: 1, pool: { source: 'class-skills', skillIds: null } },
        { kind: 'skill', id: 's2', count: 1, pool: { source: 'any', skillIds: ['athletics'] } },
        { kind: 'skill', id: 's3', count: 1, pool: { source: 'proficient', skillIds: null } },
        {
          kind: 'skill',
          id: 's4',
          count: 1,
          pool: { source: 'proficient', skillIds: ['athletics'] },
        },
        { kind: 'language', id: 'l', count: 2 },
        { kind: 'feat', id: 'f', category: 'fighting-style', alternatives: [], anyFeat: false },
        options(null),
        options('rage'),
        {
          ...options(null),
          id: 'chain',
          options: [
            { id: 'a', name: 'A', description: 'A.' },
            {
              id: 'b',
              name: 'B',
              description: 'B.',
              grants: { weaponCategories: ['martial'], armorCategories: ['heavy'] },
              prerequisite: { level: 5, optionId: 'a' },
            },
          ],
        },
      ];
      const profile = resolveProfile([
        baseLayer,
        {
          classes: [
            {
              ...fighter,
              progression,
              features: [{ ...feature, choices }],
              subclasses: [
                {
                  id: 'champion',
                  name: gendered('Champion'),
                  features: [{ ...feature, id: 'f', choices }],
                  alwaysPreparedSpells: [{ level: 3, optionId: 'a', spellIds: ['guidance'] }],
                },
              ],
            },
          ],
        },
      ]);
      expect(profile.classes[0]?.features[0]?.choices).toHaveLength(9);
      expect(profile.classes[0]?.subclasses[0]?.alwaysPreparedSpells).toEqual([
        { level: 3, optionId: 'a', spellIds: ['guidance'] },
      ]);
    });
  });

  describe('game tables', () => {
    const generation = gameTables.abilityScoreGeneration;
    const asg = (standardArrayByClass: ClassScoreArray[]): ProfileLayer => ({
      abilityScoreGeneration: { ...generation, standardArrayByClass },
    });
    const wizardAndFighter = (patch: ProfileLayer): ProfileLayer => ({
      classes: [wizard],
      ...wizardTables,
      ...patch,
    });
    const rejects = (patch: ProfileLayer, message: string): void =>
      expectProfileError(() => resolveProfile([baseLayer, patch]), message);
    const accepts = (patch: ProfileLayer): void => {
      expect(() => resolveProfile([baseLayer, patch])).not.toThrow();
    };

    describe('the standard array by class', () => {
      const owner = 'abilityScoreGeneration.standardArrayByClass';
      it('refuses an unknown class', () => {
        rejects(
          asg([{ classId: 'ghost', scores: fighterScores }]),
          `${owner} references unknown class "ghost"`,
        );
      });

      it('refuses a class listed twice, even when every class is there', () => {
        rejects(
          wizardAndFighter(
            asg([
              { classId: 'fighter', scores: fighterScores },
              { classId: 'fighter', scores: fighterScores },
            ]),
          ),
          `${owner} must list each class once`,
        );
      });

      it('refuses a missing class', () => {
        rejects(asg([]), `${owner} must list each class once`);
      });

      it('refuses an unknown ability', () => {
        const scores = { ...fighterScores, cha: 8 };
        rejects(
          asg([{ classId: 'fighter', scores }]),
          `${owner} "fighter" references unknown ability "cha"`,
        );
      });

      it('refuses scores that are not the standard array', () => {
        for (const scores of [
          { ...fighterScores, str: 14 },
          { ...fighterScores, wis: 11 },
          { str: 15, dex: 14, con: 13, int: 12 },
        ]) {
          rejects(
            asg([{ classId: 'fighter', scores: scores as typeof fighterScores }]),
            `${owner} "fighter" must assign the standard array`,
          );
        }
      });

      it('accepts the scores in any order', () => {
        const scores = { str: 10, dex: 12, con: 15, int: 13, wis: 14 } as typeof fighterScores;
        accepts(asg([{ classId: 'fighter', scores }]));
        accepts({
          abilityScoreGeneration: { ...generation, standardArray: [10, 12, 13, 14, 15] },
        });
      });
    });

    describe('the language tables', () => {
      const standard = gameTables.languageTables.standard;
      const languages = (rows: LanguageRoll[], sides = standard.sides): ProfileLayer => ({
        languageTables: { standard: { ...standard, sides, rows } },
      });
      const row = (minRoll: number, maxRoll: number): LanguageRoll => ({
        minRoll,
        maxRoll,
        languageId: 'common',
      });
      const message = 'languageTables.standard must cover each roll once, in order';

      it('refuses unknown languages', () => {
        rejects(
          {
            languageTables: {
              standard: { ...standard, knownByAllId: 'ghost' },
            },
          },
          'languageTables.standard references unknown language "ghost"',
        );
        rejects(
          languages([{ ...row(1, 1), languageId: 'ghost' }, row(2, 2)]),
          'languageTables.standard references unknown language "ghost"',
        );
      });

      it('refuses a number of chosen languages that is not whole or is negative', () => {
        for (const chosenCount of [-1, 1.5, Number.NaN]) {
          rejects(
            { languageTables: { standard: { ...standard, chosenCount } } },
            'languageTables.standard must have a whole, not negative, number of chosen languages',
          );
        }
        expect(() =>
          resolveProfile([
            baseLayer,
            { languageTables: { standard: { ...standard, chosenCount: 0 } } },
          ]),
        ).not.toThrow();
      });

      it('refuses a rare language, known by all or rolled', () => {
        const abyssal = { id: 'abyssal', name: 'Abyssal', rare: true };
        rejects(
          {
            languages: [abyssal],
            languageTables: { standard: { ...standard, knownByAllId: 'abyssal' } },
          },
          'languageTables.standard lists the rare language "abyssal"',
        );
        rejects(
          {
            languages: [abyssal],
            ...languages([row(1, 1), { ...row(2, 2), languageId: 'abyssal' }]),
          },
          'languageTables.standard lists the rare language "abyssal"',
        );
        accepts({ languages: [abyssal] });
      });

      it('refuses rolls that are left out, repeated, out of order or backwards', () => {
        rejects(languages([row(1, 1)]), message);
        rejects(languages([row(2, 2)]), message);
        rejects(languages([row(1, 2), row(2, 2)]), message);
        rejects(languages([row(1, 0), row(1, 2)]), message);
        rejects(languages([row(1, 2), row(3, 3)]), message);
        rejects(languages([row(1, 1), row(2, 2)], 3), message);
      });

      it('accepts a range that covers several rolls and a range of one', () => {
        accepts(languages([row(1, 2)]));
        accepts(languages([row(1, 1), row(2, 2)]));
      });
    });

    describe('level advancement', () => {
      const levels = (
        levelOneHitPoints: Record<string, number>,
        fixedHitPoints: Record<string, number>,
      ): ProfileLayer => ({
        levelAdvancement: { ...gameTables.levelAdvancement, levelOneHitPoints, fixedHitPoints },
      });

      it.each([
        [
          'levelOneHitPoints',
          (hitPoints: Record<string, number>) => levels(hitPoints, { fighter: 6 }),
        ],
        [
          'fixedHitPoints',
          (hitPoints: Record<string, number>) => levels({ fighter: 10 }, hitPoints),
        ],
      ])('refuses %s that a class lacks or that are not positive whole numbers', (table, build) => {
        const message = `levelAdvancement.${table} needs positive whole hit points for "fighter"`;
        for (const hitPoints of [{}, { fighter: 0 }, { fighter: -2 }, { fighter: 1.5 }]) {
          rejects(build(hitPoints), message);
        }
        accepts(build({ fighter: 1 }));
        accepts(build({ fighter: 8 }));
      });

      it('refuses hit points of an unknown class', () => {
        rejects(
          levels({ fighter: 10, ghost: 8 }, { fighter: 6 }),
          'levelAdvancement.levelOneHitPoints references unknown class "ghost"',
        );
        rejects(
          levels({ fighter: 10 }, { fighter: 6, ghost: 5 }),
          'levelAdvancement.fixedHitPoints references unknown class "ghost"',
        );
      });
    });

    describe('feat ability increases', () => {
      const increasing = (abilityIncrease: Feat['abilityIncrease']): ProfileLayer => ({
        feats: [
          {
            id: 'tough',
            name: 'Tough',
            category: 'origin',
            prerequisite: null,
            repeatable: false,
            abilityIncrease,
            choices: null,
            description: 'Resistente.',
          },
        ],
      });
      const message =
        'feat "tough" ability increase needs shapes of whole increases from the highest';

      it('accepts a feat with none, and shapes that fit the abilities it names', () => {
        accepts(increasing(null));
        accepts(increasing({ abilityIds: ['str', 'dex'], shapes: [[2], [1, 1]] }));
      });

      it('refuses an ability the profile lacks', () => {
        rejects(
          increasing({ abilityIds: ['str', 'luck' as never], shapes: [[1]] }),
          'feat "tough" ability increase references unknown ability "luck"',
        );
      });

      it('refuses shapes that are empty, not whole, not positive, not from the highest or wider than the abilities', () => {
        for (const shapes of [
          [],
          [[]],
          [[1.5]],
          [[0]],
          [[-1]],
          [[1, 2]],
          [[1, 1, 1]],
          [[2, 0]],
          [[2, 1.5]],
          [[1], [1, 2]],
          [[1], [0]],
        ]) {
          rejects(increasing({ abilityIds: ['str', 'dex'], shapes }), message);
        }
      });
    });

    describe('spellbooks', () => {
      const books = (spellbooks: LevelAdvancement['spellbooks']): ProfileLayer => ({
        levelAdvancement: { ...gameTables.levelAdvancement, spellbooks },
      });

      it('accepts whole sizes of a class that exists, with none added per level too', () => {
        accepts(books({ fighter: { initial: 1, perLevel: 0 } }));
        accepts(books({ fighter: { initial: 6, perLevel: 2 } }));
      });

      it('refuses sizes that are not whole, an initial size below one or a negative one per level', () => {
        const message = 'levelAdvancement.spellbooks needs whole sizes for "fighter"';
        for (const size of [
          { initial: 0, perLevel: 2 },
          { initial: 1.5, perLevel: 2 },
          { initial: 6, perLevel: -1 },
          { initial: 6, perLevel: 0.5 },
        ]) {
          rejects(books({ fighter: size }), message);
        }
      });

      it('refuses a spellbook of an unknown class', () => {
        rejects(
          books({ ghost: { initial: 6, perLevel: 2 } }),
          'levelAdvancement.spellbooks references unknown class "ghost"',
        );
      });
    });

    describe('feat choices', () => {
      const picking = (choices: Feat['choices']): ProfileLayer => ({
        feats: [
          {
            id: 'tough',
            name: 'Tough',
            category: 'origin',
            prerequisite: null,
            repeatable: false,
            abilityIncrease: null,
            choices,
            description: 'Resistente.',
          },
        ],
      });
      const spells = {
        kind: 'spells',
        listClassIds: ['fighter'],
        abilityIds: ['str'],
        cantrips: 2,
        spells: 1,
        spellLevel: 1,
        replacements: 1,
      } as const;
      const proficiencies = {
        kind: 'proficiencies',
        count: 3,
        skills: true,
        toolCategoryId: null,
      } as const;

      it('accepts a feat with none, spells of a list and proficiencies', () => {
        accepts(picking(null));
        accepts(picking(spells));
        accepts(picking({ ...spells, cantrips: 0 }));
        accepts(picking({ ...spells, spells: 0 }));
        accepts(picking({ ...spells, replacements: 0 }));
        accepts(picking({ ...spells, spellLevel: 9 }));
        accepts(picking(proficiencies));
        accepts(picking({ ...proficiencies, skills: false, toolCategoryId: 'gaming-sets' }));
      });

      it('refuses spells that have no list, no ability, no spell or a level out of the nine', () => {
        const message = 'feat "tough" choices need a list, abilities and whole numbers of spells';
        for (const bad of [
          { ...spells, listClassIds: [] },
          { ...spells, abilityIds: [] },
          { ...spells, cantrips: 0, spells: 0 },
          { ...spells, cantrips: -1 },
          { ...spells, cantrips: -1, spells: 2 },
          { ...spells, cantrips: 1.5 },
          { ...spells, spells: -1 },
          { ...spells, spells: 0.5 },
          { ...spells, spellLevel: 0 },
          { ...spells, spellLevel: 10 },
          { ...spells, spellLevel: 1.5 },
          { ...spells, replacements: -1 },
          { ...spells, replacements: 0.5 },
        ]) {
          rejects(picking(bad), message);
        }
      });

      it('refuses a list of a class or an ability the profile lacks', () => {
        rejects(
          picking({ ...spells, listClassIds: ['ghost'] }),
          'feat "tough" choices references unknown class "ghost"',
        );
        rejects(
          picking({ ...spells, abilityIds: ['luck' as never] }),
          'feat "tough" choices references unknown ability "luck"',
        );
      });

      it('refuses proficiencies with no whole positive count or nothing to pick', () => {
        const message = 'feat "tough" choices need a positive whole count and a kind to pick';
        for (const bad of [
          { ...proficiencies, count: 0 },
          { ...proficiencies, count: 1.5 },
          { ...proficiencies, skills: false },
        ]) {
          rejects(picking(bad), message);
        }
      });

      it('refuses a category of tools the profile lacks', () => {
        rejects(
          picking({ ...proficiencies, toolCategoryId: 'ghosts' }),
          'feat "tough" choices references unknown item category "ghosts"',
        );
      });
    });

    describe('replacements', () => {
      const replacing = (
        replacements: LevelAdvancement['replacements'],
        meleeMasteryClassIds: readonly string[] = [],
      ): ProfileLayer => ({
        levelAdvancement: { ...gameTables.levelAdvancement, replacements, meleeMasteryClassIds },
      });

      it('accepts a rule for each class, with limits or free', () => {
        accepts(replacing({ fighter: free }));
        accepts(
          replacing(
            {
              fighter: {
                cantrips: 0,
                prepared: 1,
                bonusCantrips: 2,
                fightingStyles: 1,
                choices: { 'second-wind': 1 },
              },
            },
            ['fighter'],
          ),
        );
      });

      it('refuses a class without a rule, and a rule of a class that does not exist', () => {
        rejects(replacing({}), 'levelAdvancement.replacements lacks the class "fighter"');
        rejects(
          replacing({ fighter: free, ghost: free }),
          'levelAdvancement.replacements references unknown class "ghost"',
        );
        rejects(
          replacing({ fighter: free }, ['ghost']),
          'levelAdvancement.meleeMasteryClassIds references unknown class "ghost"',
        );
      });

      it('refuses limits that are not whole or are negative', () => {
        const message = 'levelAdvancement.replacements needs whole limits for "fighter"';
        for (const bad of [
          { ...free, cantrips: -1 },
          { ...free, prepared: 1.5 },
          { ...free, bonusCantrips: -1 },
          { ...free, fightingStyles: -1 },
          { ...free, fightingStyles: 0.5 },
          { ...free, choices: { 'second-wind': -1 } },
          { ...free, choices: { 'second-wind': 0.5 } },
        ]) {
          rejects(replacing({ fighter: bad }), message);
        }
      });

      it('refuses a limit on a feature the class lacks', () => {
        rejects(
          replacing({ fighter: { ...free, choices: { ghost: 1 } } }),
          'levelAdvancement.replacements of "fighter" references unknown feature "ghost"',
        );
      });
    });

    describe('starting at higher levels', () => {
      const bands = (startingAtHigherLevels: StartingBand[]): ProfileLayer => ({
        startingAtHigherLevels,
      });
      const message = 'startingAtHigherLevels must cover each level from 2 on, in order';

      it('refuses bands that leave levels out, repeat them or run backwards', () => {
        rejects(bands([]), message);
        rejects(bands([{ ...startingBand, minLevel: 3, maxLevel: 3 }]), message);
        rejects(bands([{ ...startingBand, minLevel: 2, maxLevel: 1 }]), message);
        rejects(bands([{ ...startingBand, minLevel: 2, maxLevel: 1 }, startingBand]), message);
        rejects(bands([{ ...startingBand, minLevel: 1, maxLevel: 2 }]), message);
        rejects(bands([startingBand, startingBand]), message);
      });

      it('accepts several bands', () => {
        accepts({
          ...levelTables(4),
          classes: [{ ...fighter, weaponMasteryByLevel: [3, 3, 3, 3] }],
          startingAtHigherLevels: [
            { ...startingBand, maxLevel: 3 },
            { ...startingBand, minLevel: 4, maxLevel: 4, gold: null },
          ],
        });
      });

      it('refuses an unknown currency or rarity', () => {
        const gold = { ...startingBand.gold, currencyId: 'ghost' } as StartingGold;
        rejects(
          bands([{ ...startingBand, gold }]),
          'startingAtHigherLevels 2-2 references unknown currency "ghost"',
        );
        rejects(
          bands([{ ...startingBand, magicItems: [{ rarityId: 'ghost', count: 1 }] }]),
          'startingAtHigherLevels 2-2 references unknown magicItemRarity "ghost"',
        );
      });

      it('accepts a band without gold or magic items', () => {
        accepts(bands([{ ...startingBand, gold: null, magicItems: [] }]));
      });
    });

    describe('multiclassing', () => {
      const multiclass = (patch: Partial<MulticlassClass>): ProfileLayer => ({
        multiclassing: {
          ...gameTables.multiclassing,
          classes: [{ ...fighterMulticlass, ...patch }],
        },
      });
      const proficiencies = (patch: Partial<MulticlassProficiencies>): ProfileLayer =>
        multiclass({ proficiencies: { ...fighterMulticlass.proficiencies, ...patch } });

      it('refuses an unknown, repeated or missing class', () => {
        rejects(multiclass({ classId: 'ghost' }), 'multiclassing references unknown class "ghost"');
        rejects(
          wizardAndFighter({
            multiclassing: {
              ...gameTables.multiclassing,
              classes: [fighterMulticlass, fighterMulticlass],
            },
          }),
          'multiclassing must list each class once',
        );
        rejects(
          { multiclassing: { ...gameTables.multiclassing, classes: [] } },
          'multiclassing must list each class once',
        );
      });

      it('refuses an unknown ability in the prerequisite', () => {
        rejects(
          multiclass({ prerequisite: { match: 'all', abilityIds: ['str', 'cha'] } }),
          'multiclassing "fighter" references unknown ability "cha"',
        );
      });

      it('refuses that a class that casts no spells counts as a spellcaster', () => {
        rejects(
          multiclass({ casterShare: 'half' }),
          'multiclassing "fighter" counts as a spellcaster but the class casts no spells',
        );
        rejects(
          multiclass({ casterShare: 'full' }),
          'multiclassing "fighter" counts as a spellcaster but the class casts no spells',
        );
      });

      it('accepts a spellcaster and a class that has spells but does not count', () => {
        const wizardMulticlass = { ...fighterMulticlass, classId: 'wizard' };
        for (const casterShare of ['full', 'half', null] as const) {
          accepts({
            classes: [wizard],
            ...wizardTables,
            multiclassing: {
              ...gameTables.multiclassing,
              classes: [fighterMulticlass, { ...wizardMulticlass, casterShare }],
            },
          });
        }
      });

      it('refuses an unknown tool or category of tools', () => {
        rejects(
          proficiencies({ toolIds: ['ghost'] }),
          'multiclassing "fighter" references unknown item "ghost"',
        );
        rejects(
          proficiencies({ toolChoices: { count: 1, categoryId: 'ghost' } }),
          'multiclassing "fighter" references unknown category "ghost"',
        );
      });

      it('accepts proficiencies without tools, skills or choices', () => {
        accepts(proficiencies({ toolIds: [], toolChoices: null, skills: null }));
        accepts(proficiencies({ toolIds: ['dice', 'rope'] }));
      });

      it('refuses spell slots that are not a row of 9 for each level', () => {
        const message = 'multiclassing.casterSpellSlots needs a row of 9 per level';
        const row = [2, 0, 0, 0, 0, 0, 0, 0, 0];
        const slots = (casterSpellSlots: number[][]): ProfileLayer => ({
          multiclassing: { ...gameTables.multiclassing, casterSpellSlots },
        });
        rejects(slots([row]), message);
        rejects(slots([row, row, row]), message);
        rejects(slots([row, row.slice(1)]), message);
        rejects(slots([row.slice(1), row]), message);
        rejects(slots([row, [...row, 0]]), message);
      });
    });

    describe('travel', () => {
      const pace = gameTables.travel.paces[0] as TravelPace;
      const terrain = gameTables.travel.terrains[0] as TravelTerrain;

      it('refuses an unknown skill in the effect of a pace', () => {
        rejects(
          {
            travel: {
              ...gameTables.travel,
              paces: [
                { ...pace, effects: [{ mode: 'advantage', skillIds: ['perception', 'ghost'] }] },
              ],
            },
          },
          'travel pace "normal" references unknown skill "ghost"',
        );
      });

      it('refuses an unknown fastest pace and accepts none', () => {
        rejects(
          { travel: { ...gameTables.travel, terrains: [{ ...terrain, maxPaceId: 'ghost' }] } },
          'travel terrain "forest" references unknown pace "ghost"',
        );
        accepts({ travel: { ...gameTables.travel, terrains: [{ ...terrain, maxPaceId: null }] } });
      });

      it('accepts a pace without effects', () => {
        accepts({ travel: { ...gameTables.travel, paces: [{ ...pace, effects: [] }] } });
      });
    });

    describe('the rest', () => {
      it('refuses an XP budget that has no row for each level', () => {
        const message = 'encounterXpBudget must have one entry per level (2)';
        const row = { low: 1, moderate: 2, high: 3 };
        rejects({ encounterXpBudget: [row] }, message);
        rejects({ encounterXpBudget: [row, row, row] }, message);
      });

      it('refuses trinkets that skip a roll, repeat one or start late', () => {
        const message = 'trinkets must cover each roll from 1 on, in order';
        const trinket = (id: string, roll: number): Trinket => ({ id, roll, description: 'x' });
        rejects({ trinkets: [trinket('1', 2)] }, message);
        rejects({ trinkets: [trinket('3', 3)] }, message);
        rejects({ trinkets: [trinket('again', 1)] }, message);
        accepts({ trinkets: [trinket('2', 2)] });
        accepts({ trinkets: [{ id: '1', remove: true }] });
      });

      it('refuses a trap with an invalid range of levels', () => {
        const message = 'trap "hidden-pit" has an invalid range of levels';
        const trap = (minLevel: number, maxLevel: number): ProfileLayer => ({
          traps: [{ ...hiddenPit, severities: [{ severity: 'deadly', minLevel, maxLevel }] }],
        });
        rejects(trap(0, 2), message);
        rejects(trap(2, 1), message);
        accepts(trap(1, 1));
        accepts(trap(1, 20));
        accepts({ traps: [{ ...hiddenPit, severities: [] }] });
      });
    });
  });

  it('names the error class', () => {
    const error = new ProfileError('x');
    expect(error.name).toBe('ProfileError');
    expect(error.message).toBe('x');
    expect(error).toBeInstanceOf(Error);
  });
});

function baseWithoutCopperCosts(): ProfileLayer {
  return {
    ...baseLayer,
    baseCurrencyId: 'gp',
    items: [{ ...rope, cost: { currencyId: 'gp', amount: 1 } }, dice, arrows],
    poisons: [{ ...torpor, cost: { currencyId: 'gp', amount: 1 } }],
    backgrounds: [
      {
        ...soldier,
        equipment: [{ id: 'a', items: [{ itemId: 'rope', quantity: 2 }], money: null }],
      },
    ],
  };
}
