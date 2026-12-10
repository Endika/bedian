import { beforeAll, describe, expect, it } from 'vitest';
import { loadSrdLayer } from '../../../src/content/srd-5.2';
import type { RuleProfile } from '../../../src/domain/rules/RuleProfile';
import { resolveProfile } from '../../../src/domain/rules/resolveProfile';

let profile: RuleProfile;

beforeAll(async () => {
  profile = resolveProfile([await loadSrdLayer()]);
});

const byId = <T extends { readonly id: string }>(list: readonly T[], id: string): T => {
  const found = list.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No entry "${id}"`);
  }
  return found;
};

const CLASS_IDS = [
  'barbarian',
  'bard',
  'cleric',
  'druid',
  'fighter',
  'monk',
  'paladin',
  'ranger',
  'rogue',
  'sorcerer',
  'warlock',
  'wizard',
];

describe('the chapters of creation, glossary preface and tools', () => {
  const descendants = (rootId: string) => {
    const ids = new Set([rootId]);
    for (const { id, parentId } of profile.ruleSections) {
      if (parentId !== null && ids.has(parentId)) {
        ids.add(id);
      }
    }
    return profile.ruleSections.filter(({ id }) => ids.has(id));
  };

  it('has the headings of each chapter, which a count of the printed headings gives', () => {
    const sizes = Object.fromEntries(
      ['playing-the-game', 'character-creation', 'rules-glossary', 'gameplay-toolbox'].map((id) => [
        id,
        descendants(id).length,
      ]),
    );
    expect(sizes).toEqual({
      'playing-the-game': 113,
      'character-creation': 45,
      'rules-glossary': 3,
      'gameplay-toolbox': 59,
    });
    const creation = descendants('character-creation');
    expect(creation.filter(({ sidebar }) => sidebar)).toHaveLength(2);
    expect(creation.filter(({ parentId }) => parentId === 'character-creation')).toHaveLength(6);
  });

  it('keeps the headings that the data and the sections split in place', () => {
    const names = (parentId: string) =>
      profile.ruleSections
        .filter((section) => section.parentId === parentId)
        .map(({ name }) => name);
    expect(names('character-creation')).toEqual([
      'Elegir una hoja de personaje',
      'Crear tu personaje',
      'Progresión de niveles',
      'Comenzar en niveles superiores',
      'Multiclase',
      'Bagatelas',
    ]);
    expect(names('create-your-character')).toEqual([
      'Paso 1: elegir una clase',
      'Paso 2: origen del personaje',
      'Paso 3: puntuaciones de característica',
      'Paso 4: alineamiento',
      'Paso 5: detalles de la creación del personaje',
    ]);
    expect(names('rules-glossary')).toEqual([
      'Convenciones del glosario',
      'Definiciones de las reglas',
    ]);
    expect(names('gameplay-toolbox')).toEqual([
      'Ritmo de viaje',
      'Crear un trasfondo',
      'Maldiciones y enfermedades mágicas',
      'Efectos ambientales',
      'Miedo y estrés psicológico',
      'Veneno',
      'Trampas',
      'Encuentros de combate',
    ]);
  });

  it('imports the text verbatim, with tables flattened into a header line and key: value lines', () => {
    const text = (id: string) => byId(profile.ruleSections, id).description;
    expect(text('create-your-character-step-3-ability-scores-generate-your-scores')).toContain(
      'Costes en puntos de las puntuaciones de característica (Puntuación: Coste)\n8: 0\n9: 1',
    );
    expect(text('travel-pace')).toContain(
      'Terreno de viaje (Terreno: Ritmo máximo: Distancia en encuentros: CD para forrajear: CD para orientarse: CD de búsqueda)\nAcuático: Especial†: 6d6 × 3 m: 15: 10: 15',
    );
    expect(text('level-advancement-gaining-a-level')).toContain(
      'Puntos de golpe establecidos por clase (Clase: Puntos de golpe por nivel)\nBárbaro: 7 + modificador por Con',
    );
    expect(text('multiclassing-class-features-spellcasting')).toContain(
      '• La mitad de tus niveles de explorador y paladín (redondeando hacia arriba).\nDespués, busca',
    );
    expect(
      text('combat-encounters-combat-encounter-difficulty-step-2-determine-your-xp-budget'),
    ).toContain('20: 6400: 13 200: 22 000');
    expect(text('level-advancement-bonus-feats-at-level-20')).toMatch(/^Los GM pueden utilizar/);
    expect(text('trinkets').split('\n')).toHaveLength(102);
    expect(text('glossary-conventions')).toMatch(/otras partes de las reglas\.$/);
  });

  it('keeps the examples of poisons and traps out of the sections, as data of their own', () => {
    const ids = profile.ruleSections.map(({ id }) => id);
    expect(ids).toContain('poison-sample-poisons');
    expect(ids).toContain('traps-example-traps');
    expect(
      profile.ruleSections.filter(({ parentId }) => parentId === 'poison-sample-poisons'),
    ).toEqual([]);
    expect(
      profile.ruleSections.filter(({ parentId }) => parentId === 'traps-example-traps'),
    ).toEqual([]);
    expect(profile.poisons).toHaveLength(14);
    expect(profile.traps).toHaveLength(8);
  });
});

describe('the abbreviations', () => {
  it('has the 33 abbreviations of the glossary in the order of the Spanish alphabet', () => {
    expect(profile.abbreviations).toHaveLength(33);
    expect(new Set(profile.abbreviations.map(({ abbreviation }) => abbreviation)).size).toBe(33);
    expect(profile.abbreviations.map(({ abbreviation }) => abbreviation)).toEqual([
      'BC',
      'C',
      'CA',
      'Car',
      'CB',
      'CD',
      'CM',
      'CN',
      'Con',
      'Des',
      'Fue',
      'GM',
      'Int',
      'LB',
      'LM',
      'LN',
      'M',
      'N',
      'NB',
      'NM',
      'pc',
      'pe',
      'pg',
      'PNJ',
      'po',
      'pp',
      'ppt',
      'PX',
      'R',
      'S',
      'Sab',
      'V',
      'VD',
    ]);
    expect(byId(profile.abbreviations, 'ac')).toEqual({
      id: 'ac',
      abbreviation: 'CA',
      meaning: 'Clase de armadura',
    });
    expect(byId(profile.abbreviations, 'cr').meaning).toBe('Valor de desafío');
    expect(byId(profile.abbreviations, 'sp')).toMatchObject({ abbreviation: 'pp' });
    expect(byId(profile.abbreviations, 'pp')).toMatchObject({ abbreviation: 'ppt' });
  });
});

describe('the generation of the ability scores', () => {
  it('has the standard array, the random method and the point buy of the SRD', () => {
    const g = profile.abilityScoreGeneration;
    expect(g.standardArray).toEqual([15, 14, 13, 12, 10, 8]);
    expect(g.random).toMatchObject({ rolls: 6, dice: 4, sides: 6, keepHighest: 3 });
    expect(g.random.description).toBe(
      'Tira 4d6 y apunta la suma de los tres dados más altos. Haz esto otras cinco veces para obtener seis números.',
    );
    expect(g.pointBuy.budget).toBe(27);
    expect(g.pointBuy.costs).toEqual([
      { score: 8, cost: 0 },
      { score: 9, cost: 1 },
      { score: 10, cost: 2 },
      { score: 11, cost: 3 },
      { score: 12, cost: 4 },
      { score: 13, cost: 5 },
      { score: 14, cost: 7 },
      { score: 15, cost: 9 },
    ]);
  });

  it('gives each class the standard array of its table', () => {
    const { standardArrayByClass } = profile.abilityScoreGeneration;
    expect(standardArrayByClass.map(({ classId }) => classId)).toEqual([
      'barbarian',
      'bard',
      'warlock',
      'cleric',
      'druid',
      'ranger',
      'fighter',
      'sorcerer',
      'wizard',
      'monk',
      'paladin',
      'rogue',
    ]);
    expect(byClassId(standardArrayByClass, 'barbarian').scores).toEqual({
      str: 15,
      dex: 13,
      con: 14,
      int: 10,
      wis: 12,
      cha: 8,
    });
    expect(byClassId(standardArrayByClass, 'rogue').scores).toEqual({
      str: 12,
      dex: 15,
      con: 13,
      int: 14,
      wis: 10,
      cha: 8,
    });
    expect(byClassId(standardArrayByClass, 'wizard').scores).toEqual({
      str: 8,
      dex: 12,
      con: 13,
      int: 15,
      wis: 14,
      cha: 10,
    });
    for (const { classId, scores } of standardArrayByClass) {
      const primary = byId(profile.classes, classId).primaryAbilities;
      const best = Math.max(...Object.values(scores));
      expect(
        primary.some((abilityId) => scores[abilityId] === best),
        classId,
      ).toBe(true);
    }
  });
});

const byClassId = <T extends { readonly classId: string }>(
  list: readonly T[],
  classId: string,
): T => {
  const found = list.find((entry) => entry.classId === classId);
  if (found === undefined) {
    throw new Error(`No class "${classId}"`);
  }
  return found;
};

describe('the languages', () => {
  it('has the standard languages by the roll of 1d12 and the rare ones', () => {
    const { standard } = profile.languageTables;
    const rareIds = profile.languages.filter(({ rare }) => rare).map(({ id }) => id);
    expect(standard.sides).toBe(12);
    expect(standard.knownByAllId).toBe('common');
    expect(standard.rows).toEqual([
      { minRoll: 1, maxRoll: 1, languageId: 'draconic' },
      { minRoll: 2, maxRoll: 3, languageId: 'elvish' },
      { minRoll: 4, maxRoll: 5, languageId: 'dwarvish' },
      { minRoll: 6, maxRoll: 6, languageId: 'giant' },
      { minRoll: 7, maxRoll: 7, languageId: 'gnomish' },
      { minRoll: 8, maxRoll: 8, languageId: 'goblin' },
      { minRoll: 9, maxRoll: 9, languageId: 'common-sign-language' },
      { minRoll: 10, maxRoll: 11, languageId: 'halfling' },
      { minRoll: 12, maxRoll: 12, languageId: 'orc' },
    ]);
    expect(rareIds.sort()).toEqual([
      'abyssal',
      'celestial',
      'deep-speech',
      'druidic',
      'infernal',
      'primordial',
      'sylvan',
      'thieves-cant',
      'undercommon',
    ]);
    const all = [
      standard.knownByAllId,
      ...standard.rows.map(({ languageId }) => languageId),
      ...rareIds,
    ];
    expect(new Set(all).size).toBe(19);
    expect(profile.languages).toHaveLength(19);
  });
});

describe('level advancement and starting at higher levels', () => {
  it('has the hit points of each class and the five steps of gaining a level', () => {
    const { levelOneHitPoints, fixedHitPoints, steps } = profile.levelAdvancement;
    expect(fixedHitPoints).toEqual({
      barbarian: 7,
      bard: 5,
      cleric: 5,
      druid: 5,
      fighter: 6,
      monk: 5,
      paladin: 6,
      ranger: 6,
      rogue: 5,
      sorcerer: 4,
      warlock: 5,
      wizard: 4,
    });
    expect(levelOneHitPoints.barbarian).toBe(12);
    expect(levelOneHitPoints.wizard).toBe(6);
    expect(steps.map(({ id, name }) => [id, name])).toEqual([
      ['choose-a-class', 'Elegir una clase'],
      ['adjust-hit-points', 'Ajustar los puntos de golpe y los dados de golpe'],
      ['record-class-features', 'Apuntar los nuevos rasgos de clase'],
      ['adjust-proficiency-bonus', 'Ajustar el bonificador por competencia'],
      ['adjust-ability-modifiers', 'Ajustar los modificadores por característica'],
    ]);
    expect(steps[0]?.description).toMatch(/^La mayoría de personajes progresan/);
  });

  it('has the equipment of the four bands of levels', () => {
    expect(profile.startingAtHigherLevels).toEqual([
      { minLevel: 2, maxLevel: 4, gold: null, magicItems: [{ rarityId: 'common', count: 1 }] },
      {
        minLevel: 5,
        maxLevel: 10,
        gold: { currencyId: 'gp', base: 500, dice: { count: 1, sides: 10, multiplier: 25 } },
        magicItems: [
          { rarityId: 'common', count: 1 },
          { rarityId: 'uncommon', count: 1 },
        ],
      },
      {
        minLevel: 11,
        maxLevel: 16,
        gold: { currencyId: 'gp', base: 5000, dice: { count: 1, sides: 10, multiplier: 250 } },
        magicItems: [
          { rarityId: 'common', count: 2 },
          { rarityId: 'uncommon', count: 3 },
          { rarityId: 'rare', count: 1 },
        ],
      },
      {
        minLevel: 17,
        maxLevel: 20,
        gold: { currencyId: 'gp', base: 20000, dice: { count: 1, sides: 10, multiplier: 250 } },
        magicItems: [
          { rarityId: 'common', count: 2 },
          { rarityId: 'uncommon', count: 4 },
          { rarityId: 'rare', count: 3 },
          { rarityId: 'very-rare', count: 1 },
        ],
      },
    ]);
  });
});

describe('multiclassing', () => {
  it('asks for 13 in the primary abilities, all of them or any one as the class says', () => {
    const m = profile.multiclassing;
    expect(m.minimumScore).toBe(13);
    expect(m.classes.map(({ classId }) => classId)).toEqual(CLASS_IDS);
    expect(byClassId(m.classes, 'fighter').prerequisite).toEqual({
      match: 'any',
      abilityIds: ['str', 'dex'],
    });
    expect(byClassId(m.classes, 'monk').prerequisite).toEqual({
      match: 'all',
      abilityIds: ['dex', 'wis'],
    });
    expect(byClassId(m.classes, 'paladin').prerequisite).toEqual({
      match: 'all',
      abilityIds: ['str', 'cha'],
    });
    expect(byClassId(m.classes, 'wizard').prerequisite).toEqual({
      match: 'all',
      abilityIds: ['int'],
    });
    for (const { classId, prerequisite } of m.classes) {
      const primary = byId(profile.classes, classId).primaryAbilities;
      expect([...prerequisite.abilityIds].sort(), classId).toEqual([...primary].sort());
    }
  });

  it('counts the levels of each class towards the spellcaster level as the SRD says', () => {
    const shares = Object.fromEntries(
      profile.multiclassing.classes.map(({ classId, casterShare }) => [classId, casterShare]),
    );
    expect(shares).toEqual({
      barbarian: null,
      bard: 'full',
      cleric: 'full',
      druid: 'full',
      fighter: null,
      monk: null,
      paladin: 'half',
      ranger: 'half',
      rogue: null,
      sorcerer: 'full',
      warlock: null,
      wizard: 'full',
    });
  });

  it('gives the proficiencies of the first level in another class', () => {
    const { classes } = profile.multiclassing;
    expect(byClassId(classes, 'barbarian').proficiencies).toEqual({
      weaponCategories: ['martial'],
      armorCategories: ['shield'],
      skills: null,
      toolIds: [],
      toolChoices: null,
    });
    expect(byClassId(classes, 'bard').proficiencies).toEqual({
      weaponCategories: [],
      armorCategories: ['light'],
      skills: { count: 1, pool: 'any' },
      toolIds: [],
      toolChoices: { count: 1, categoryId: 'musical-instruments' },
    });
    expect(byClassId(classes, 'ranger').proficiencies).toEqual({
      weaponCategories: ['martial'],
      armorCategories: ['light', 'medium', 'shield'],
      skills: { count: 1, pool: 'class' },
      toolIds: [],
      toolChoices: null,
    });
    expect(byClassId(classes, 'rogue').proficiencies).toEqual({
      weaponCategories: [],
      armorCategories: ['light'],
      skills: { count: 1, pool: 'class' },
      toolIds: ['thieves-tools'],
      toolChoices: null,
    });
    for (const id of ['monk', 'sorcerer', 'wizard']) {
      expect(byClassId(classes, id).proficiencies, id).toEqual({
        weaponCategories: [],
        armorCategories: [],
        skills: null,
        toolIds: [],
        toolChoices: null,
      });
    }
  });

  it('has the spell slots of each spellcaster level, such as 4, 3 and 2 at level 5', () => {
    const slots = profile.multiclassing.casterSpellSlots;
    expect(slots).toHaveLength(20);
    expect(slots[0]).toEqual([2, 0, 0, 0, 0, 0, 0, 0, 0]);
    expect(slots[4]).toEqual([4, 3, 2, 0, 0, 0, 0, 0, 0]);
    expect(slots[10]).toEqual([4, 3, 3, 3, 2, 1, 0, 0, 0]);
    expect(slots[11]).toEqual(slots[10]);
    expect(slots[19]).toEqual([4, 3, 3, 3, 3, 2, 2, 1, 1]);
    const first = byId(profile.classes, 'wizard').spellcasting;
    expect(first?.spellSlots[4]).toEqual(expect.arrayContaining([4, 3, 2]));
  });
});

describe('travel', () => {
  it('has the three paces with their distances and effects', () => {
    expect(profile.travel.paces).toEqual([
      {
        id: 'fast',
        name: 'Rápido',
        metresPerMinute: 120,
        kilometresPerHour: 6,
        kilometresPerDay: 45,
        effects: [
          { mode: 'disadvantage', skillIds: ['perception', 'survival'] },
          { mode: 'disadvantage', skillIds: ['stealth'] },
        ],
      },
      {
        id: 'normal',
        name: 'Normal',
        metresPerMinute: 90,
        kilometresPerHour: 4.5,
        kilometresPerDay: 36,
        effects: [{ mode: 'disadvantage', skillIds: ['stealth'] }],
      },
      {
        id: 'slow',
        name: 'Lento',
        metresPerMinute: 60,
        kilometresPerHour: 3,
        kilometresPerDay: 27,
        effects: [{ mode: 'advantage', skillIds: ['perception', 'survival'] }],
      },
    ]);
  });

  it('has the eleven terrains with their dice and difficulty classes', () => {
    const { terrains } = profile.travel;
    expect(terrains.map(({ name }) => name)).toEqual([
      'Acuático',
      'Bosque',
      'Colina',
      'Costa',
      'Desierto',
      'Glacial',
      'Infraoscuridad',
      'Localidad',
      'Montaña',
      'Pantano',
      'Pradera',
    ]);
    expect(byId(terrains, 'mountain')).toEqual({
      id: 'mountain',
      name: 'Montaña',
      maxPaceId: 'slow',
      encounterDistance: { count: 4, sides: 10, metresPerDie: 3 },
      foragingDc: 20,
      navigationDc: 15,
      searchDc: 20,
      note: null,
    });
    expect(byId(terrains, 'waterborne').maxPaceId).toBeNull();
    expect(byId(terrains, 'waterborne').note).toMatch(
      /^El ritmo de viaje de los personajes mientras se desplacen por el agua/,
    );
    expect(byId(terrains, 'arctic')).toMatchObject({
      maxPaceId: 'fast',
      foragingDc: 20,
      navigationDc: 10,
      searchDc: 10,
    });
    expect(byId(terrains, 'arctic').note).toMatch(/esquís/);
    expect(terrains.filter(({ note }) => note !== null)).toHaveLength(2);
  });
});

describe('the XP budget of an encounter', () => {
  it('has the budget per character of each level and difficulty', () => {
    const budget = profile.encounterXpBudget;
    expect(budget).toHaveLength(20);
    expect(budget[0]).toEqual({ low: 50, moderate: 75, high: 100 });
    expect(budget[14]).toEqual({ low: 3300, moderate: 5400, high: 7800 });
    expect(budget[19]).toEqual({ low: 6400, moderate: 13200, high: 22000 });
    for (const { low, moderate, high } of budget) {
      expect(low).toBeLessThan(moderate);
      expect(moderate).toBeLessThan(high);
    }
  });
});

describe('the trinkets', () => {
  it('has the 100 trinkets of the table in the order of the roll', () => {
    const { trinkets } = profile;
    expect(trinkets).toHaveLength(100);
    expect(trinkets.map(({ roll }) => roll)).toEqual(
      Array.from({ length: 100 }, (_, index) => index + 1),
    );
    expect(trinkets.map(({ id }) => id)).toEqual(trinkets.map(({ roll }) => String(roll)));
    expect(trinkets[0]?.description).toBe('La mano momificada de un goblin');
    expect(new Set(trinkets.map(({ description }) => description)).size).toBe(100);
    expect(trinkets.every(({ description }) => description.length > 3)).toBe(true);
  });
});

describe('the example traps', () => {
  it('has the eight traps with the levels they are moderate or deadly at', () => {
    const summary = profile.traps.map(({ id, name, severities }) => [id, name, severities]);
    expect(summary).toEqual([
      ['poisoned-needle', 'Aguja envenenada', [{ severity: 'moderate', minLevel: 1, maxLevel: 4 }]],
      ['poisoned-darts', 'Dardos envenenados', [{ severity: 'deadly', minLevel: 1, maxLevel: 4 }]],
      [
        'fire-casting-statue',
        'Estatua que escupe fuego',
        [{ severity: 'deadly', minLevel: 1, maxLevel: 4 }],
      ],
      ['spiked-pit', 'Pozo con pinchos', [{ severity: 'deadly', minLevel: 1, maxLevel: 4 }]],
      ['hidden-pit', 'Pozo escondido', [{ severity: 'moderate', minLevel: 1, maxLevel: 4 }]],
      ['falling-net', 'Red que cae', [{ severity: 'moderate', minLevel: 1, maxLevel: 4 }]],
      [
        'rolling-stone',
        'Roca rodante',
        [
          { severity: 'deadly', minLevel: 11, maxLevel: 16 },
          { severity: 'moderate', minLevel: 17, maxLevel: 20 },
        ],
      ],
      ['collapsing-roof', 'Techo que se hunde', [{ severity: 'deadly', minLevel: 1, maxLevel: 4 }]],
    ]);
  });

  it('has the trigger, duration, description and countermeasures of each trap', () => {
    for (const trap of profile.traps) {
      for (const text of [trap.trigger, trap.duration, trap.description, trap.countermeasures]) {
        expect(text.length, trap.id).toBeGreaterThan(0);
      }
    }
    const darts = byId(profile.traps, 'poisoned-darts');
    expect(darts.trigger).toBe('Una criatura que pise una placa de presión');
    expect(darts.duration).toBe(
      'Instantánea, y la trampa se reinicia al principio del siguiente turno si se ha activado menos de tres veces',
    );
    expect(byId(profile.traps, 'poisoned-needle').trigger).toBe(
      'Una criatura que no abra bien la cerradura de la trampa o no consiga desarmarla',
    );
    expect(byId(profile.traps, 'rolling-stone').description).toMatch(
      /^Cuando una criatura pise una placa de presión oculta/,
    );
    expect(byId(profile.traps, 'rolling-stone').duration).toBe('Hasta que la roca deje de rodar');
  });

  it('adapts the traps to higher levels with a paragraph and a table where the SRD has them', () => {
    const withTable = profile.traps
      .filter(({ levelTable }) => levelTable !== null)
      .map(({ id }) => id);
    expect(withTable).toEqual([
      'poisoned-needle',
      'fire-casting-statue',
      'spiked-pit',
      'hidden-pit',
      'collapsing-roof',
    ]);
    expect(profile.traps.filter(({ scaling }) => scaling === null).map(({ id }) => id)).toEqual([
      'rolling-stone',
    ]);
    expect(byId(profile.traps, 'poisoned-needle').levelTable).toEqual({
      columns: ['Niveles', 'Daño de veneno', 'CD de salvación'],
      rows: [
        ['5–10', '11 (2d10)', '13'],
        ['11–16', '22 (4d10)', '15'],
        ['17–20', '55 (10d10)', '17'],
      ],
    });
    expect(byId(profile.traps, 'spiked-pit').levelTable).toEqual({
      columns: ['Niveles', 'Profundidad del pozo', 'Daño'],
      rows: [
        ['5–10', '9 m', '10 (3d6) contundente más 13 (3d8) perforante'],
        ['11–16', '18 m', '21 (6d6) contundente más 36 (8d8) perforante'],
        ['17–20', '36 m', '42 (12d6) contundente más 57 (13d8) perforante'],
      ],
    });
    expect(byId(profile.traps, 'hidden-pit').levelTable?.columns).toEqual([
      'Niveles',
      'Profundidad del pozo',
      'Daño contundente',
    ]);
    for (const { id, levelTable } of profile.traps) {
      for (const row of levelTable?.rows ?? []) {
        expect(row, id).toHaveLength(levelTable?.columns.length ?? 0);
      }
    }
  });
});

describe('clean Spanish text', () => {
  const texts = (): [string, string][] => [
    ...profile.abbreviations.flatMap(({ id, abbreviation, meaning }): [string, string][] => [
      [`${id} abbreviation`, abbreviation],
      [`${id} meaning`, meaning],
    ]),
    ...profile.trinkets.map(({ id, description }): [string, string] => [
      `trinket ${id}`,
      description,
    ]),
    ...profile.traps.flatMap((trap): [string, string][] => [
      [`${trap.id} name`, trap.name],
      [`${trap.id} trigger`, trap.trigger],
      [`${trap.id} duration`, trap.duration],
      [`${trap.id} description`, trap.description],
      [`${trap.id} countermeasures`, trap.countermeasures],
      [`${trap.id} scaling`, trap.scaling ?? 'x'],
      ...(trap.levelTable?.columns ?? []).map((c): [string, string] => [`${trap.id} column`, c]),
      ...(trap.levelTable?.rows.flat() ?? []).map((c): [string, string] => [`${trap.id} cell`, c]),
    ]),
    ...profile.levelAdvancement.steps.flatMap(({ id, name, description }): [string, string][] => [
      [`${id} name`, name],
      [`${id} description`, description],
    ]),
    ['random method', profile.abilityScoreGeneration.random.description],
    ...profile.travel.paces.map((pace): [string, string] => [`pace ${pace.id}`, pace.name]),
    ...profile.travel.terrains.flatMap((terrain): [string, string][] => [
      [`terrain ${terrain.id}`, terrain.name],
      [`note ${terrain.id}`, terrain.note ?? 'x'],
    ]),
  ];

  it('has no soft hyphens, no-break spaces, page numbers, glued colons or leading punctuation', () => {
    expect(texts().length).toBeGreaterThan(300);
    for (const [where, text] of texts()) {
      expect(text.length, where).toBeGreaterThan(0);
      expect(text, where).not.toMatch(/[­ ]/);
      expect(text, where).not.toMatch(/:\S/);
      expect(text, where).not.toMatch(/^[\s.,;:)\]•]/);
      expect(text, where).not.toMatch(/\s$|\s{2}|Documento de referencia|\n\d{1,3}\n/);
    }
  });

  it('gives every section a known parent and a unique name under it', () => {
    const ids = new Set(profile.ruleSections.map(({ id }) => id));
    for (const { id, parentId } of profile.ruleSections) {
      expect(parentId === null || ids.has(parentId), id).toBe(true);
    }
    expect(
      new Set(profile.ruleSections.map(({ name, parentId }) => `${parentId}|${name}`)).size,
    ).toBe(profile.ruleSections.length);
  });

  it('repeats in the data the text of the sections it comes from', () => {
    const text = (id: string) => byId(profile.ruleSections, id).description;
    const trinketLines = text('trinkets').split('\n');
    for (const { roll, description } of profile.trinkets) {
      const number = String(roll === 100 ? 0 : roll).padStart(2, '0');
      expect(trinketLines, `trinket ${roll}`).toContain(`${number}: ${description}`);
    }
    const advancement = text('level-advancement-gaining-a-level');
    for (const { name, description } of profile.levelAdvancement.steps) {
      expect(advancement, name).toContain(`${name}. ${description}`);
    }
    expect(text('create-your-character-step-3-ability-scores-generate-your-scores')).toContain(
      `Generación aleatoria. ${profile.abilityScoreGeneration.random.description}`,
    );
  });
});
