import type {
  ClassBook,
  EquipmentBook,
  Lookups,
  MagicItemBook,
  MonsterBook,
  RuleBook,
  SpellBook,
} from '../../src/application/compendium/CompendiumRepository';
import type {
  Armor,
  Background,
  CharacterClass,
  ClassFeature,
  Feat,
  Item,
  Monster,
  MonsterEntry,
  MonsterIndexEntry,
  Poison,
  RuleEntry,
  RuleSection,
  Species,
  Spell,
  Weapon,
} from '../../src/domain/rules/RuleProfile';

export const lookups: Lookups = {
  abilities: [
    { id: 'str', name: 'Fuerza', abbreviation: 'FUE' },
    { id: 'dex', name: 'Destreza', abbreviation: 'DES' },
    { id: 'con', name: 'Constitución', abbreviation: 'CON' },
    { id: 'int', name: 'Inteligencia', abbreviation: 'INT' },
    { id: 'wis', name: 'Sabiduría', abbreviation: 'SAB' },
    { id: 'cha', name: 'Carisma', abbreviation: 'CAR' },
  ],
  skills: [
    { id: 'perception', name: 'Percepción', ability: 'wis' },
    { id: 'stealth', name: 'Sigilo', ability: 'dex' },
    { id: 'insight', name: 'Perspicacia', ability: 'wis' },
    { id: 'religion', name: 'Religión', ability: 'int' },
    { id: 'arcana', name: 'Conocimiento arcano', ability: 'int' },
  ],
  languages: [
    { id: 'common', name: 'Común', rare: false },
    { id: 'draconic', name: 'Dracónico', rare: false },
  ],
  damageTypes: [
    { id: 'fire', name: 'Fuego', examples: '' },
    { id: 'slashing', name: 'Cortante', examples: '' },
    { id: 'poison', name: 'Veneno', examples: '' },
  ],
  conditions: [{ id: 'poisoned', name: 'Envenenado', description: '' }],
  senses: [
    { id: 'darkvision', name: 'Visión en la oscuridad' },
    { id: 'blindsight', name: 'Visión ciega' },
  ],
  speedModes: [
    { id: 'walk', name: 'Caminar' },
    { id: 'fly', name: 'Volar' },
    { id: 'climb', name: 'Trepar' },
  ],
  creatureTypes: [
    { id: 'dragon', name: 'Dragón' },
    { id: 'beast', name: 'Bestia' },
    { id: 'humanoid', name: 'Humanoide' },
    { id: 'aberration', name: 'Aberración' },
  ],
  creatureSizes: [
    { id: 'tiny', name: 'Diminuto' },
    { id: 'small', name: 'Pequeño' },
    { id: 'medium', name: 'Mediano' },
    { id: 'large', name: 'Grande' },
    { id: 'huge', name: 'Enorme' },
  ],
};

const castable = { verbal: true, somatic: true, material: null };

export function spell(overrides: Partial<Spell> & Pick<Spell, 'id' | 'name'>): Spell {
  return {
    level: 1,
    school: 'evocation',
    classes: ['wizard'],
    castingTime: 'Acción',
    range: '18 m',
    components: castable,
    duration: 'Instantáneo',
    concentration: false,
    ritual: false,
    description: 'Un efecto mágico.',
    higherLevel: null,
    ...overrides,
  };
}

const spells: Spell[] = [
  spell({
    id: 'fireball',
    name: 'Bola de fuego',
    level: 3,
    classes: ['sorcerer', 'wizard'],
    range: '45 m',
    components: { verbal: true, somatic: true, material: 'una bolita de guano de murciélago' },
    description: 'Una explosión de llamas.\nCausa 8d6 de daño de fuego.',
    higherLevel: 'El daño aumenta en 1d6 por cada nivel por encima del 3.',
  }),
  spell({
    id: 'acid-splash',
    name: 'Salpicadura ácida',
    level: 0,
    classes: ['sorcerer', 'wizard'],
    higherLevel: 'El daño aumenta en 1d6 en los niveles 5, 11 y 17.',
  }),
  spell({
    id: 'hold-person',
    name: 'Inmovilizar persona',
    level: 2,
    school: 'enchantment',
    classes: ['bard', 'wizard'],
    concentration: true,
    duration: 'Concentración, hasta 1 minuto',
  }),
  spell({
    id: 'detect-magic',
    name: 'Detectar magia',
    level: 1,
    school: 'divination',
    classes: ['bard', 'cleric', 'wizard'],
    concentration: true,
    ritual: true,
    duration: 'Concentración, hasta 10 minutos',
    components: { verbal: true, somatic: true, material: 'una pizca de hierro' },
  }),
  spell({ id: 'message', name: 'Mensaje', level: 0, school: 'transmutation', classes: ['bard'] }),
];

export const spellBook: SpellBook = {
  spells,
  schools: [
    { id: 'transmutation', name: 'Transmutación' },
    { id: 'evocation', name: 'Evocación' },
    { id: 'abjuration', name: 'Abjuración' },
    { id: 'enchantment', name: 'Encantamiento' },
    { id: 'divination', name: 'Adivinación' },
  ],
  classes: [
    { id: 'wizard', name: 'Mago' },
    { id: 'bard', name: 'Bardo' },
    { id: 'sorcerer', name: 'Hechicero' },
    { id: 'cleric', name: 'Clérigo' },
  ],
};

const monsterIndex: MonsterIndexEntry[] = [
  {
    id: 'goblin',
    name: 'Goblin',
    challengeRating: 0.25,
    type: 'humanoid',
    sizes: ['small'],
    swarmSize: null,
  },
  {
    id: 'adult-red-dragon',
    name: 'Dragón rojo adulto',
    challengeRating: 17,
    type: 'dragon',
    sizes: ['huge'],
    swarmSize: null,
  },
  {
    id: 'swarm-of-bats',
    name: 'Enjambre de murciélagos',
    challengeRating: 0.25,
    type: 'beast',
    sizes: ['large'],
    swarmSize: 'tiny',
  },
  {
    id: 'bandit',
    name: 'Bandido',
    challengeRating: 0.125,
    type: 'humanoid',
    sizes: ['medium', 'small'],
    swarmSize: null,
  },
  {
    id: 'aboleth',
    name: 'Aboleth',
    challengeRating: 10,
    type: 'aberration',
    sizes: ['large'],
    swarmSize: null,
  },
];

export const monsterBook: MonsterBook = {
  entries: monsterIndex,
  types: lookups.creatureTypes,
  sizes: lookups.creatureSizes,
};

const abilities = (scores: number[]): Monster['abilities'] =>
  (['str', 'dex', 'con', 'int', 'wis', 'cha'] as const).map((abilityId, index) => {
    const score = scores[index] ?? 10;
    const modifier = Math.floor((score - 10) / 2);
    return { abilityId, score, modifier, save: modifier + (abilityId === 'dex' ? 2 : 0) };
  });

const entry = (name: string, description: string): MonsterEntry => ({
  name,
  description,
  attack: null,
  save: null,
});

export function monster(overrides: Partial<Monster> & Pick<Monster, 'id' | 'name'>): Monster {
  return {
    sizes: ['medium'],
    type: 'humanoid',
    swarmSize: null,
    tags: [],
    alignment: 'neutral',
    armorClass: 12,
    initiative: { modifier: 1, score: 11 },
    hitPoints: { average: 11, formula: '2d8 + 2' },
    speeds: [{ modeId: 'walk', metres: 9, hover: false, note: null }],
    abilities: abilities([10, 12, 10, 10, 10, 10]),
    skills: [],
    damageVulnerabilities: [],
    damageResistances: [],
    damageImmunities: [],
    conditionImmunities: [],
    gear: [],
    senses: [],
    sensesNote: null,
    passivePerception: 10,
    languages: { languageIds: [], description: '' },
    challenge: { rating: 0.25, xp: 50, xpInLair: null },
    proficiencyBonus: 2,
    traits: [],
    actions: [],
    bonusActions: [],
    reactions: [],
    attacksPerAction: 1,
    legendaryActions: null,
    ...overrides,
  };
}

export const goblin = monster({
  id: 'goblin',
  name: 'Goblin',
  sizes: ['small'],
  tags: ['goblinoide'],
  alignment: 'neutral malvado',
  gear: ['cimitarra'],
  senses: [{ senseId: 'darkvision', metres: 18 }],
  languages: { languageIds: ['common'], description: 'común, goblin' },
  traits: [entry('Huida ágil', 'Puede retirarse o esconderse como acción adicional.')],
  actions: [entry('Cimitarra', 'Tirada de ataque cuerpo a cuerpo: +4.')],
  bonusActions: [entry('Esconderse', 'El goblin se esconde.')],
});

export const redDragon = monster({
  id: 'adult-red-dragon',
  name: 'Dragón rojo adulto',
  sizes: ['huge'],
  type: 'dragon',
  tags: ['cromático'],
  alignment: 'caótico malvado',
  armorClass: 19,
  initiative: { modifier: 12, score: 22 },
  hitPoints: { average: 256, formula: '19d12 + 133' },
  speeds: [
    { modeId: 'walk', metres: 12, hover: false, note: null },
    { modeId: 'fly', metres: 24, hover: true, note: 'solo en su guarida' },
  ],
  abilities: abilities([27, 10, 25, 16, 13, 23]),
  skills: [{ skillId: 'perception', bonus: 13 }],
  damageVulnerabilities: [{ note: 'el frío intenso' }],
  damageResistances: [{ damageTypeId: 'slashing' }],
  damageImmunities: [{ damageTypeId: 'fire' }],
  conditionImmunities: [
    { conditionId: 'poisoned', note: null },
    { conditionId: 'poisoned', note: 'salvo con magia' },
  ],
  senses: [{ senseId: 'blindsight', metres: 18 }],
  sensesNote: 'Escucha todo',
  passivePerception: 23,
  languages: { languageIds: ['common', 'draconic'], description: 'común, dracónico' },
  challenge: { rating: 17, xp: 18000, xpInLair: 20000 },
  proficiencyBonus: 6,
  traits: [entry('Resistencia legendaria (3/día)', 'Puede superar una salvación fallada.')],
  actions: [
    entry('Desgarro', 'Tirada de ataque cuerpo a cuerpo: +14.\n• Daño cortante.\n• Daño de fuego.'),
    entry(
      'Lanzamiento de conjuros',
      'El dragón lanza uno de los siguientes conjuros:\nA voluntad: detectar magia, orden imperiosa (versión de nivel 2)\n1/día: bola de fuego',
    ),
  ],
  reactions: [entry('Cola', 'Golpea con la cola.')],
  legendaryActions: {
    description: 'Usos de acciones legendarias: 3.',
    actions: [entry('Abalanzarse', 'Se mueve y ataca.')],
  },
});

export const monsters: Monster[] = [goblin, redDragon];

export const magicItemBook: MagicItemBook = {
  categories: [
    { id: 'armor', name: 'Armadura' },
    { id: 'weapon', name: 'Arma' },
    { id: 'wand', name: 'Varita' },
    { id: 'wondrous-item', name: 'Objeto maravilloso' },
  ],
  rarities: [
    { id: 'common', name: 'Común' },
    { id: 'rare', name: 'Rara' },
    { id: 'very-rare', name: 'Muy rara' },
    { id: 'varies', name: 'Rareza variable' },
  ],
  items: [
    {
      id: 'bag-of-holding',
      name: 'Bolsa de contención',
      category: 'wondrous-item',
      rarity: 'rare',
      variants: [],
      attunement: null,
      base: null,
      description: 'Una bolsa más grande por dentro.',
    },
    {
      id: 'dwarven-thrower',
      name: 'Martillo arrojadizo enano',
      category: 'weapon',
      rarity: 'very-rare',
      variants: [],
      attunement: { restriction: 'un enano' },
      base: { itemIds: ['warhammer'], description: null },
      description: 'Un martillo con runas.',
    },
    {
      id: 'armor-plus',
      name: 'Armadura +1, +2 o +3',
      category: 'armor',
      rarity: 'varies',
      variants: [
        { id: 'armor-1', name: 'Armadura +1', rarity: 'rare' },
        { id: 'armor-2', name: 'Armadura +2', rarity: 'very-rare' },
      ],
      attunement: { restriction: null },
      base: { itemIds: [], description: 'cualquier armadura' },
      description: 'Tienes un bonificador a la CA.',
    },
    {
      id: 'weapon-plus',
      name: 'Arma +1',
      category: 'weapon',
      rarity: 'rare',
      variants: [],
      attunement: null,
      base: { itemIds: ['warhammer', 'shortbow'], description: null },
      description: 'Tienes un bonificador al ataque.',
    },
    {
      id: 'wand-of-wonder',
      name: 'Varita de maravillas',
      category: 'wand',
      rarity: 'rare',
      variants: [],
      attunement: { restriction: null },
      base: null,
      description: 'Un efecto al azar.\n(1d6: Efecto)\n1: Nada.',
    },
  ],
};

const gear = (overrides: Partial<Item> & Pick<Item, 'id' | 'name'>): Item => ({
  categories: ['adventuring-gear'],
  cost: { amount: 1, currencyId: 'gp' },
  weight: 1,
  bundleSize: 1,
  ...overrides,
});

const warhammer: Weapon = {
  ...gear({
    id: 'warhammer',
    name: 'Martillo de guerra',
    categories: ['martial-melee-weapons', 'weapons'],
    cost: { amount: 15, currencyId: 'gp' },
    weight: 2,
  }),
  category: 'martial',
  ranged: false,
  damage: '1d8',
  versatileDamage: '1d10',
  damageType: 'slashing',
  properties: ['versatile', 'unknown-property'],
  mastery: 'push',
  range: null,
  thrownRange: null,
  ammunition: null,
};

const shortbow: Weapon = {
  ...gear({
    id: 'shortbow',
    name: 'Arco corto',
    categories: ['simple-ranged-weapons', 'weapons'],
    cost: { amount: 25, currencyId: 'gp' },
    weight: 1,
  }),
  category: 'simple',
  ranged: true,
  damage: '1d6',
  versatileDamage: null,
  damageType: 'slashing',
  properties: ['ammunition'],
  mastery: null,
  range: { normal: 24, long: 96 },
  thrownRange: { normal: 6, long: null },
  ammunition: 'arrows',
};

const armor = (overrides: Partial<Armor> & Pick<Armor, 'id' | 'name'>): Armor => ({
  ...gear({ id: overrides.id, name: overrides.name, categories: ['armor'] }),
  category: 'light',
  baseAc: 11,
  dexCap: null,
  strengthRequirement: null,
  stealthDisadvantage: false,
  ...overrides,
});

const poison: Poison = {
  id: 'basic-poison',
  name: 'Veneno básico',
  type: 'injury',
  cost: { amount: 100, currencyId: 'gp' },
  description: 'Una dosis de veneno.',
};

export const equipmentBook: EquipmentBook = {
  items: [
    gear({
      id: 'rope',
      name: 'Cuerda',
      categories: ['adventuring-gear', 'tools'],
      weight: null,
      cost: null,
      contents: [
        { itemId: 'arrows', quantity: 20 },
        { itemId: 'lost', quantity: 1 },
      ],
    }),
    gear({ id: 'arrows', name: 'Flechas', categories: ['ammunition'], bundleSize: 20 }),
  ],
  weapons: [warhammer, shortbow],
  armors: [
    armor({
      id: 'leather-armor',
      name: 'Armadura de cuero',
      strengthRequirement: 10,
      stealthDisadvantage: true,
    }),
    armor({ id: 'breastplate', name: 'Coraza', category: 'medium', baseAc: 14, dexCap: 2 }),
    armor({ id: 'chain-mail', name: 'Cota de mallas', category: 'heavy', baseAc: 16, dexCap: 0 }),
    armor({
      id: 'shield',
      name: 'Escudo',
      category: 'shield',
      baseAc: 2,
      dexCap: 0,
      categories: ['armor', 'shields'],
    }),
  ],
  categories: [
    { id: 'adventuring-gear', name: 'Equipo de aventureros' },
    { id: 'ammunition', name: 'Munición' },
    { id: 'armor', name: 'Armaduras' },
    { id: 'shields', name: 'Escudos' },
    { id: 'martial-melee-weapons', name: 'Armas cuerpo a cuerpo marciales' },
    { id: 'simple-ranged-weapons', name: 'Armas a distancia sencillas' },
    { id: 'weapons', name: 'Armas' },
    { id: 'tools', name: 'Herramientas' },
  ],
  properties: [
    { id: 'versatile', name: 'Versátil', description: 'Se usa a una o dos manos.' },
    { id: 'ammunition', name: 'Munición', description: 'Gasta munición.' },
  ],
  masteries: [{ id: 'push', name: 'Empujar', description: 'Empuja al objetivo 3 m.' }],
  poisons: [poison],
  poisonTypes: [{ id: 'injury', name: 'Herida' }],
  currencies: [
    { id: 'gp', name: 'Pieza de oro', abbreviation: 'po', valueInBase: 100 },
    { id: 'cp', name: 'Pieza de cobre', abbreviation: 'pc', valueInBase: 1 },
  ],
  damageTypes: lookups.damageTypes,
};

const feature = (
  overrides: Partial<ClassFeature> & Pick<ClassFeature, 'id' | 'name'>,
): ClassFeature => ({
  level: 1,
  levels: [1],
  description: 'Un rasgo.',
  languageIds: [],
  choices: [],
  ...overrides,
});

const levels20 = Array.from({ length: 20 }, (_, index) => index + 1);

export const wizard: CharacterClass = {
  id: 'wizard',
  name: { masculine: 'Mago', feminine: 'Maga', neutral: 'Mage' },
  hitDie: 6,
  primaryAbilities: ['int', 'wis'],
  primaryAbilityMode: 'all',
  savingThrows: ['int', 'wis'],
  skillChoices: { count: 2, options: ['arcana', 'insight'] },
  armorProficiencies: [],
  weaponProficiencies: { categories: ['simple'], weaponIds: ['warhammer'] },
  toolProficiencies: {
    granted: [{ itemId: 'rope' }],
    choices: [{ count: 1, from: [{ categoryId: 'tools' }, { itemId: 'arrows' }] }],
  },
  startingEquipment: [
    {
      id: 'a',
      items: [
        { itemId: 'rope', quantity: 2 },
        { itemId: 'arrows', quantity: 1, note: 'de oraciones' },
        { categoryId: 'tools', quantity: 1 },
        { chosenTool: true, quantity: 1 },
      ],
      money: { amount: 5, currencyId: 'gp' },
    },
    { id: 'b', items: [], money: { amount: 50, currencyId: 'gp' } },
  ],
  spellcasting: {
    ability: 'int',
    cantripsKnown: levels20.map((level) => 3 + Math.floor(level / 10)),
    spellsPrepared: levels20.map((level) => 3 + level),
    spellSlots: levels20.map((level) => [
      Math.min(level + 1, 4),
      level > 2 ? 2 : 0,
      0,
      0,
      0,
      0,
      0,
      0,
      0,
    ]),
    recoversOnShortRest: false,
  },
  weaponMasteryByLevel: [],
  subclassLevel: 3,
  abilityScoreImprovementLevels: [4],
  progression: [],
  features: [
    feature({ id: 'spellcasting', name: 'Lanzamiento de conjuros' }),
    feature({ id: 'recovery', name: 'Recuperación arcana', level: 1, levels: [1, 2] }),
  ],
  subclasses: [
    {
      id: 'evoker',
      name: { masculine: 'Evocador', feminine: 'Evocadora', neutral: 'Evocadore' },
      features: [feature({ id: 'sculpt', name: 'Moldear conjuros', level: 3, levels: [3] })],
      alwaysPreparedSpells: [{ level: 3, spellIds: ['fireball'] }],
    },
  ],
};

export const barbarian: CharacterClass = {
  ...wizard,
  id: 'barbarian',
  name: { masculine: 'Bárbaro', feminine: 'Bárbara', neutral: 'Bárbare' },
  hitDie: 12,
  primaryAbilities: ['str', 'dex'],
  primaryAbilityMode: 'any',
  armorProficiencies: ['light', 'medium', 'shield'],
  weaponProficiencies: { categories: ['simple', 'martial'], weaponIds: [] },
  toolProficiencies: { granted: [], choices: [] },
  startingEquipment: [],
  weaponMasteryByLevel: levels20.map((level) => (level < 4 ? 2 : 3)),
  spellcasting: null,
  progression: [
    { id: 'rages', name: 'N.º de furias', unit: 'count', values: levels20.map(() => 2) },
    { id: 'rage-damage', name: 'Daño por furia', unit: 'bonus', values: levels20.map(() => 2) },
  ],
  features: [
    feature({
      id: 'rage',
      name: 'Furia',
      choices: [
        { kind: 'language', id: 'lang', count: 1 },
        {
          kind: 'options',
          id: 'opts',
          count: 1,
          countProgressionId: null,
          options: [{ id: 'bear', name: 'Oso', description: 'Resistencia a todo.' }],
        },
      ],
    }),
  ],
  subclasses: [
    {
      id: 'berserker',
      name: { masculine: 'Berserker', feminine: 'Berserker', neutral: 'Berserker' },
      features: [],
      alwaysPreparedSpells: [],
    },
  ],
};

export const warlock: CharacterClass = {
  ...wizard,
  id: 'warlock',
  name: { masculine: 'Brujo', feminine: 'Bruja', neutral: 'Bruje' },
  primaryAbilities: ['cha'],
  primaryAbilityMode: 'all',
  weaponMasteryByLevel: levels20.map(() => 0),
  spellcasting: {
    ability: 'cha',
    cantripsKnown: levels20.map(() => 0),
    spellsPrepared: levels20.map((level) => level + 1),
    spellSlots: levels20.map((level) =>
      level < 2 ? [1, 0, 0, 0, 0, 0, 0, 0, 0] : [0, 2, 0, 0, 0, 0, 0, 0, 0],
    ),
    recoversOnShortRest: true,
  },
};

export const classBook: ClassBook = {
  classes: [wizard, barbarian, warlock],
  proficiencyBonusByLevel: levels20.map((level) => 2 + Math.floor((level - 1) / 4)),
};

export const species: Species[] = [
  {
    id: 'tiefling',
    name: 'Tiefling',
    forms: { masculine: 'Tiefling', feminine: 'Tiefling', neutral: 'Tiefling' },
    sizes: ['medium', 'small'],
    speed: 9,
    traits: [
      { id: 'darkvision', name: 'Visión en la oscuridad', description: 'Ves en la penumbra.' },
    ],
    spells: [
      { level: 1, spellId: 'message' },
      { level: 1, spellId: 'acid-splash' },
    ],
    choices: [
      {
        kind: 'lineage',
        id: 'legacy',
        name: 'Legado infernal',
        options: [
          {
            id: 'abyssal',
            name: 'Abisal',
            description: 'Resistencia al veneno.',
            spells: [{ level: 3, spellId: 'hold-person' }],
          },
          { id: 'chthonic', name: 'Ctónico', description: 'Resistencia necrótica.', spells: [] },
        ],
      },
      { kind: 'skill', id: 'skill', name: 'Habilidad', skillIds: ['insight'] },
    ],
  },
  {
    id: 'human',
    name: 'Humano',
    forms: { masculine: 'Humano', feminine: 'Humano', neutral: 'Humano' },
    sizes: ['medium'],
    speed: 9,
    traits: [],
    spells: [],
    choices: [],
  },
];

export const backgrounds: Background[] = [
  {
    id: 'acolyte',
    name: 'Acólito',
    forms: { masculine: 'Acólito', feminine: 'Acólito', neutral: 'Acólito' },
    abilityOptions: ['int', 'wis', 'cha'],
    originFeat: 'alert',
    originFeatOption: 'cleric',
    skillProficiencies: ['insight', 'religion'],
    toolProficiency: { itemId: 'rope' },
    equipment: [
      {
        id: 'a',
        items: [
          { itemId: 'rope', quantity: 2 },
          { itemId: 'arrows', quantity: 1, note: 'de oraciones' },
        ],
        money: { amount: 8, currencyId: 'gp' },
      },
      { id: 'b', items: [], money: { amount: 50, currencyId: 'gp' } },
    ],
  },
  {
    id: 'sage',
    name: 'Sabio',
    forms: { masculine: 'Sabio', feminine: 'Sabio', neutral: 'Sabio' },
    abilityOptions: ['con', 'int', 'wis'],
    originFeat: 'missing-feat',
    originFeatOption: null,
    skillProficiencies: ['arcana', 'religion'],
    toolProficiency: { categoryId: 'adventuring-gear' },
    equipment: [],
  },
  {
    id: 'hermit',
    name: 'Ermitaño',
    forms: { masculine: 'Ermitaño', feminine: 'Ermitaño', neutral: 'Ermitaño' },
    abilityOptions: ['con', 'wis', 'cha'],
    originFeat: 'alert',
    originFeatOption: null,
    skillProficiencies: ['insight', 'religion'],
    toolProficiency: { itemId: 'unknown-item' },
    equipment: [],
  },
];

export const feats: Feat[] = [
  {
    id: 'alert',
    name: 'Alerta',
    category: 'origin',
    prerequisite: null,
    repeatable: false,
    abilityIncrease: null,
    choices: null,
    description: 'Iniciativa mejorada.',
  },
  {
    id: 'ability-score-improvement',
    name: 'Mejora de característica',
    category: 'general',
    prerequisite: { minLevel: 4, abilityScore: null, featureId: null },
    repeatable: true,
    abilityIncrease: null,
    choices: null,
    description: 'Aumenta una característica.',
  },
  {
    id: 'archery',
    name: 'Tiro con arco',
    category: 'fighting-style',
    prerequisite: { minLevel: null, abilityScore: null, featureId: 'fighting-style' },
    repeatable: false,
    abilityIncrease: null,
    choices: null,
    description: 'Bonificador a distancia.',
  },
  {
    id: 'boon-of-recall',
    name: 'Don de recuerdo',
    category: 'epic-boon',
    prerequisite: {
      minLevel: 19,
      abilityScore: { abilities: ['int', 'wis'], minimum: 13 },
      featureId: 'other-feature',
    },
    repeatable: false,
    abilityIncrease: null,
    choices: null,
    description: 'Recuerdas conjuros.',
  },
];

const ruleEntries: RuleEntry[] = [
  { id: 'condition', name: 'Estado', tag: null, seeAlso: [], description: 'Los estados.' },
  {
    id: 'grappled',
    name: 'Agarrado',
    tag: 'condition',
    seeAlso: ['prone', 'missing', 'proficiency'],
    description: 'Velocidad 0.\n• Ataques afectados.',
  },
  {
    id: 'prone',
    name: 'Derribado',
    tag: 'condition',
    seeAlso: [],
    description: 'Estás en el suelo.',
  },
  { id: 'proficiency', name: 'Competencia', tag: null, seeAlso: [], description: 'Bonificador.' },
];

export const ruleSections: RuleSection[] = [
  { id: 'playing-the-game', name: 'Cómo jugar', parentId: null, sidebar: false, description: '' },
  {
    id: 'the-rhythm-of-play',
    name: 'El ritmo del juego',
    parentId: 'playing-the-game',
    sidebar: false,
    description: 'Se juega por turnos.',
  },
  {
    id: 'exceptions',
    name: 'Las excepciones',
    parentId: 'the-rhythm-of-play',
    sidebar: true,
    description: 'Mandan las excepciones.',
  },
];

export const ruleBook: RuleBook = { entries: ruleEntries, sections: ruleSections };
