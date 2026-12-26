import { describe, expect, it } from 'vitest';
import { loadSrdLayer } from '../../src/content/srd-5.2';
import { resolveProfile } from '../../src/domain/rules/resolveProfile';
import { byId, glossary, layer, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

describe('the lean layer for creating characters', () => {
  it('resolves, keeps what a character reads and skips monsters, poisons, magic items and rules', async () => {
    const lean = resolveProfile([await loadSrdLayer({ creationOnly: true })]);
    expect(lean.classes).toEqual(profile.classes);
    expect(lean.monsters).toEqual([]);
    expect(lean.poisons).toEqual([]);
    expect(lean.magicItems).toEqual([]);
    expect(lean.magicItemRarities).toEqual(profile.magicItemRarities);
    expect(lean.magicItemCategories).toEqual(profile.magicItemCategories);
    expect(lean.ruleEntries).toEqual([]);
    expect(profile.monsters.length).toBeGreaterThan(0);
  });

  it('the full layer keeps the monsters that the lean one leaves out', async () => {
    const full = await loadSrdLayer();
    expect(full.monsters?.length).toBeGreaterThan(0);
    expect(full.monsters?.every((monster) => monster !== undefined)).toBe(true);
  });
});

describe('the SRD 5.2 layer', () => {
  it('has exactly the content of the SRD', () => {
    expect(Object.keys(layer).sort()).toEqual([
      'abbreviations',
      'abilities',
      'abilityScoreGeneration',
      'alignments',
      'armors',
      'backgrounds',
      'baseCurrencyId',
      'classes',
      'conditions',
      'creatureSizes',
      'creatureTypes',
      'currencies',
      'damageTypes',
      'effects',
      'encounterXpBudget',
      'feats',
      'id',
      'itemCategories',
      'items',
      'languageTables',
      'languages',
      'levelAdvancement',
      'magicItemCategories',
      'magicItemRarities',
      'magicItems',
      'maxLevel',
      'mechanicsId',
      'monsters',
      'multiclassing',
      'name',
      'poisonTypes',
      'poisons',
      'proficiencyBonusByLevel',
      'ruleEntries',
      'ruleSections',
      'senses',
      'skills',
      'species',
      'speedModes',
      'spellSchools',
      'spells',
      'startingAtHigherLevels',
      'traps',
      'travel',
      'trinkets',
      'weaponMasteries',
      'weaponProperties',
      'weapons',
      'xpByLevel',
    ]);
    expect(layer.classes).toHaveLength(12);
    expect(layer.spells).toHaveLength(339);
  });

  it('resolves into a full profile on its own, with every reference found', () => {
    expect(profile.id).toBe('srd-5.2');
    expect(profile.name).toBe('D&D · SRD 5.2');
    expect(profile.baseCurrencyId).toBe('cp');
    expect(profile.maxLevel).toBe(20);
    expect(profile.spells).toHaveLength(339);
    expect(profile.spellSchools).toHaveLength(8);
  });
});

describe('abilities and skills', () => {
  it('has the six abilities in Spanish', () => {
    expect(profile.abilities).toEqual([
      { id: 'str', name: 'Fuerza', abbreviation: 'Fue' },
      { id: 'dex', name: 'Destreza', abbreviation: 'Des' },
      { id: 'con', name: 'Constitución', abbreviation: 'Con' },
      { id: 'int', name: 'Inteligencia', abbreviation: 'Int' },
      { id: 'wis', name: 'Sabiduría', abbreviation: 'Sab' },
      { id: 'cha', name: 'Carisma', abbreviation: 'Car' },
    ]);
  });

  it('has the eighteen skills, each with its ability', () => {
    expect(profile.skills).toHaveLength(18);
    expect(byId(profile.skills, 'perception')).toEqual({
      id: 'perception',
      name: 'Percepción',
      ability: 'wis',
    });
    expect(profile.skills.map((skill) => [skill.name, skill.ability])).toEqual([
      ['Acrobacias', 'dex'],
      ['Trato con animales', 'wis'],
      ['Conocimiento arcano', 'int'],
      ['Atletismo', 'str'],
      ['Engaño', 'cha'],
      ['Historia', 'int'],
      ['Perspicacia', 'wis'],
      ['Intimidación', 'cha'],
      ['Investigación', 'int'],
      ['Medicina', 'wis'],
      ['Naturaleza', 'int'],
      ['Percepción', 'wis'],
      ['Interpretación', 'cha'],
      ['Persuasión', 'cha'],
      ['Religión', 'int'],
      ['Juego de manos', 'dex'],
      ['Sigilo', 'dex'],
      ['Supervivencia', 'wis'],
    ]);
  });

  it('has the nineteen languages, nine of them rare', () => {
    expect(profile.languages).toHaveLength(19);
    expect(profile.languages.filter((language) => language.rare).map((l) => l.name)).toEqual([
      'Abisal',
      'Celestial',
      'Habla de las profundidades',
      'Druídico',
      'Infernal',
      'Primordial',
      'Silvano',
      'Jerga de ladrones',
      'Infracomún',
    ]);
    expect(byId(profile.languages, 'common')).toEqual({
      id: 'common',
      name: 'Común',
      rare: false,
    });
  });
});

describe('species', () => {
  it('has the nine species', () => {
    expect(profile.species.map((species) => species.name)).toEqual([
      'Dracónido',
      'Enano',
      'Elfo',
      'Gnomo',
      'Goliat',
      'Mediano',
      'Humano',
      'Orco',
      'Tiefling',
    ]);
  });

  it('gives the dwarf its size, speed in metres and traits', () => {
    const dwarf = byId(profile.species, 'dwarf');
    expect(dwarf.sizes).toEqual(['medium']);
    expect(dwarf.speed).toBe(9);
    expect(dwarf.traits.map((trait) => trait.name)).toEqual([
      'Visión en la oscuridad',
      'Resistencia enana',
      'Aguante enano',
      'Afinidad con la piedra',
    ]);
    expect(byId(dwarf.traits, 'darkvision-120').description).toBe(
      'Tienes visión en la oscuridad hasta 36 m.',
    );
    expect(dwarf.choices).toEqual([]);
  });

  it('lets humans pick a small or medium size, a skill and an origin feat', () => {
    const human = byId(profile.species, 'human');
    expect(human.sizes).toEqual(['small', 'medium']);
    expect(human.choices.map((choice) => choice.kind)).toEqual(['skill', 'feat']);
    const [skill, feat] = human.choices;
    expect(skill).toMatchObject({ id: 'skillful', name: 'Diestro' });
    expect(skill && 'skillIds' in skill && skill.skillIds).toEqual(profile.skills.map((s) => s.id));
    expect(feat).toEqual({ kind: 'feat', id: 'versatile', name: 'Versátil', category: 'origin' });
  });

  it('gives elves a lineage and a choice of skill', () => {
    const elf = byId(profile.species, 'elf');
    const [lineage, skill] = elf.choices;
    expect(lineage).toMatchObject({ kind: 'lineage', id: 'elven-lineage', name: 'Linaje élfico' });
    expect(lineage && 'options' in lineage && lineage.options.map((o) => o.name)).toEqual([
      'Drow',
      'Alto elfo',
      'Elfo de los bosques',
    ]);
    expect(skill).toEqual({
      kind: 'skill',
      id: 'keen-senses',
      name: 'Sentidos agudos',
      skillIds: ['insight', 'perception', 'survival'],
    });
  });

  it('counts the lineages, ancestries and legacies of the other species', () => {
    const counts = Object.fromEntries(
      profile.species.map((species) => [
        species.id,
        species.choices.flatMap((choice) => (choice.kind === 'lineage' ? choice.options : []))
          .length,
      ]),
    );
    expect(counts).toEqual({
      dragonborn: 10,
      dwarf: 0,
      elf: 3,
      gnome: 2,
      goliath: 6,
      halfling: 0,
      human: 0,
      orc: 0,
      tiefling: 3,
    });
  });

  it('splits the dragonborn breath weapon and damage resistance as the Spanish SRD does', () => {
    expect(byId(profile.species, 'dragonborn').traits.map((trait) => trait.name)).toEqual([
      'Linaje dracónico',
      'Ataque de aliento',
      'Resistencia al daño',
      'Visión en la oscuridad',
      'Vuelo dracónico',
    ]);
  });

  it('converts the speed of the goliath from 35 feet to 10.5 metres', () => {
    expect(byId(profile.species, 'goliath').speed).toBe(10.5);
  });
});

describe('backgrounds', () => {
  it('has the four backgrounds', () => {
    expect(profile.backgrounds.map((background) => background.name)).toEqual([
      'Acólito',
      'Criminal',
      'Erudito',
      'Soldado',
    ]);
  });

  it('describes the soldier in full', () => {
    expect(byId(profile.backgrounds, 'soldier')).toEqual({
      id: 'soldier',
      name: 'Soldado',
      forms: { masculine: 'Soldado', feminine: 'Soldado', neutral: 'Soldado' },
      abilityOptions: ['str', 'dex', 'con'],
      originFeat: 'savage-attacker',
      originFeatOption: null,
      skillProficiencies: ['athletics', 'intimidation'],
      toolProficiency: { categoryId: 'gaming-sets' },
      equipment: [
        {
          id: 'a',
          items: [
            { itemId: 'spear', quantity: 1 },
            { itemId: 'shortbow', quantity: 1 },
            { itemId: 'arrows', quantity: 20 },
            { categoryId: 'gaming-sets', quantity: 1 },
            { itemId: 'healers-kit', quantity: 1 },
            { itemId: 'quiver', quantity: 1 },
            { itemId: 'clothes-travelers', quantity: 1 },
          ],
          money: { currencyId: 'gp', amount: 14 },
        },
        { id: 'b', items: [], money: { currencyId: 'gp', amount: 50 } },
      ],
    });
  });

  it('points the acolyte and the sage at the spell list of their Magic Initiate', () => {
    const acolyte = byId(profile.backgrounds, 'acolyte');
    expect(acolyte.originFeat).toBe('magic-initiate');
    expect(acolyte.originFeatOption).toBe('cleric');
    expect(acolyte.toolProficiency).toEqual({ itemId: 'calligraphers-supplies' });
    expect(acolyte.equipment[0]?.items[1]).toEqual({
      itemId: 'book',
      quantity: 1,
      note: 'de oraciones',
    });
    expect(byId(profile.backgrounds, 'sage').originFeatOption).toBe('wizard');
  });
});

describe('the rules glossary and the rules chapter', () => {
  const entries = () => profile.ruleEntries;
  const sections = () => profile.ruleSections;
  const texts = () => [
    ...entries().map(({ id, description }) => ({ id, description })),
    ...sections().map(({ id, description }) => ({ id, description })),
    ...profile.conditions.map(({ id, description }) => ({ id, description })),
    ...profile.damageTypes.map(({ id, examples }) => ({ id, description: examples })),
    ...profile.feats.map(({ id, description }) => ({ id, description })),
  ];

  it('has the 155 entries of the glossary and the 210 headings and 10 sidebars of the rules chapters', () => {
    expect(entries()).toHaveLength(155);
    expect(sections().filter(({ sidebar }) => !sidebar)).toHaveLength(210);
    expect(sections().filter(({ sidebar }) => sidebar)).toHaveLength(10);
    expect(new Set(entries().map(({ name }) => name)).size).toBe(155);
  });

  it('names the rules in Spanish', () => {
    const names = Object.fromEntries(entries().map(({ id, name }) => [id, name]));
    expect(names).toMatchObject({
      grappled: 'Agarrado',
      prone: 'Derribado',
      advantage: 'Ventaja',
      disadvantage: 'Desventaja',
      'opportunity-attacks': 'Ataques de oportunidad',
    });
  });

  it('tags the entries and gives every condition a rule', () => {
    expect(entries().filter(({ tag }) => tag === 'condition')).toHaveLength(15);
    expect(entries().map(({ tag }) => tag)).toContain('hazard');
    for (const condition of profile.conditions) {
      const entry = byId(entries(), condition.id);
      expect(entry.tag, condition.id).toBe('condition');
      expect(entry.description, condition.id).toBe(condition.description);
    }
    expect(byId(profile.conditions, 'grappled').description).toContain('agarrado');
  });

  it('links the entries to each other', () => {
    expect(byId(entries(), 'condition').seeAlso).toContain('grappled');
    for (const entry of entries()) {
      expect(entry.seeAlso).not.toContain(entry.id);
    }
  });

  it('nests the parts of the chapter under the part they belong to', () => {
    const ids = new Set(sections().map(({ id }) => id));
    for (const section of sections()) {
      if (section.parentId !== null) {
        expect(ids.has(section.parentId), section.id).toBe(true);
      }
    }
    expect(sections().filter(({ parentId }) => parentId === null)).toEqual([
      expect.objectContaining({ id: 'playing-the-game', name: 'Cómo jugar' }),
      expect.objectContaining({ id: 'character-creation', name: 'Creación de personajes' }),
      expect.objectContaining({ id: 'rules-glossary', name: 'Glosario de reglas' }),
      expect.objectContaining({ id: 'gameplay-toolbox', name: 'Herramientas del juego' }),
    ]);
    expect(byId(sections(), 'the-rhythm-of-play').parentId).toBe('playing-the-game');
    expect(byId(sections(), 'travel-pace').parentId).toBe('gameplay-toolbox');
  });

  it('gives each damage type its examples', () => {
    expect(byId(profile.damageTypes, 'fire').examples).toBe('Calor insoportable, llamas');
    expect(byId(profile.damageTypes, 'acid').examples).toBe(
      'Enzimas digestivas, líquidos corrosivos',
    );
  });

  it('has the seven epic boons and offers one at level 19', () => {
    const boons = profile.feats.filter(({ category }) => category === 'epic-boon');
    expect(boons.map(({ name }) => name)).toContain('Don de la pericia en combate');
    expect(boons.map(({ name }) => name)).toContain('Don del viaje dimensional');
    expect(boons.every(({ prerequisite }) => prerequisite?.minLevel === 19)).toBe(true);
    expect(byId(boons, 'boon-of-spell-recall').prerequisite?.featureId).toBe('spellcasting');
    for (const characterClass of profile.classes) {
      const feature = byId(characterClass.features, `${characterClass.id}-epic-boon`);
      expect(feature.choices, characterClass.id).toEqual([
        { kind: 'feat', id: 'boon', category: 'epic-boon', alternatives: [], anyFeat: true },
      ]);
    }
  });

  it('lets every Ability Score Improvement take any feat of the character', () => {
    for (const characterClass of profile.classes) {
      const feature = byId(
        characterClass.features,
        `${characterClass.id}-ability-score-improvement`,
      );
      expect(feature.choices, characterClass.id).toEqual([
        { kind: 'feat', id: 'feat', category: 'general', alternatives: [], anyFeat: true },
      ]);
    }
    const style = byId(byId(profile.classes, 'fighter').features, 'fighter-fighting-style');
    expect(style.choices[0]).toMatchObject({ category: 'fighting-style', anyFeat: false });
  });

  it('keeps the sidebars as children of the part they belong to', () => {
    const sidebars = sections().filter(({ sidebar }) => sidebar);
    expect(sidebars.map(({ name, parentId }) => [name, parentId])).toEqual([
      ['Las excepciones se imponen a las reglas generales', 'the-rhythm-of-play'],
      ['Redondear hacia abajo', 'the-six-abilities'],
      ['Inspiración heroica', 'd20-tests'],
      ['Orden de marcha', 'exploration-travel'],
      ['Jugar con una cuadrícula', 'combat-the-order-of-combat-your-turn'],
      ['Atacantes y objetivos ocultos', 'combat-making-an-attack'],
      ['Descansar', 'damage-and-healing-healing'],
      ['Noquear a una criatura', 'damage-and-healing-dropping-to-0-hit-points'],
      ['Criaturas sin alineamiento', 'create-your-character-step-4-alignment'],
      ['Dotes adicionales en el nivel 20', 'level-advancement'],
    ]);
    const turn = byId(sections(), 'combat-the-order-of-combat-your-turn').description;
    expect(turn).toContain('Interactuar con cosas.');
    expect(turn).toContain('No hacer nada en tu turno.');
    expect(turn).not.toContain('Casillas.');
  });

  it('leaves the text empty only where a part is no more than a heading of other parts', () => {
    const empty = sections().filter(({ description }) => description === '');
    expect(empty.map(({ id }) => id)).toEqual([
      'playing-the-game',
      'character-creation',
      'rules-glossary',
      'gameplay-toolbox',
      'environmental-effects',
    ]);
    for (const { id } of empty) {
      expect(
        sections().some(({ parentId }) => parentId === id),
        id,
      ).toBe(true);
    }
  });

  it('has clean Spanish text everywhere', () => {
    const containers = new Set(sections().map(({ parentId }) => parentId));
    for (const { id, description } of texts()) {
      if (!containers.has(id)) {
        expect(description.length, id).toBeGreaterThan(0);
      }
      expect(description, id).not.toMatch(/[\u00AD\u00A0]/);
      expect(description, id).not.toMatch(/:\S/);
      expect(description, id).not.toMatch(/^[\s.,;:)\]•]/);
      expect(description, id).not.toMatch(/Documento de referencia|\n\d{1,3}\n/);
    }
  });
});

describe('feats', () => {
  it('has the origin, general and fighting style feats of the SRD', () => {
    const idsOf = (category: string) =>
      profile.feats.filter((feat) => feat.category === category).map((feat) => feat.id);
    expect(idsOf('origin')).toEqual(['alert', 'magic-initiate', 'savage-attacker', 'skilled']);
    expect(idsOf('general')).toEqual(['ability-score-improvement', 'grappler']);
    expect(idsOf('fighting-style')).toEqual([
      'archery',
      'defense',
      'great-weapon-fighting',
      'two-weapon-fighting',
    ]);
    expect(idsOf('epic-boon')).toEqual([
      'boon-of-combat-prowess',
      'boon-of-dimensional-travel',
      'boon-of-fate',
      'boon-of-irresistible-offense',
      'boon-of-spell-recall',
      'boon-of-the-night-spirit',
      'boon-of-truesight',
    ]);
    expect(profile.feats).toHaveLength(17);
  });

  it('records prerequisites and repeatability', () => {
    expect(byId(profile.feats, 'grappler')).toMatchObject({
      name: 'Apresador',
      prerequisite: {
        minLevel: 4,
        abilityScore: { abilities: ['str', 'dex'], minimum: 13 },
        featureId: null,
      },
      repeatable: false,
    });
    expect(byId(profile.feats, 'ability-score-improvement')).toMatchObject({
      prerequisite: { minLevel: 4, abilityScore: null, featureId: null },
      repeatable: true,
    });
    expect(byId(profile.feats, 'archery')).toMatchObject({
      name: 'Tiro con arco',
      prerequisite: { minLevel: null, abilityScore: null, featureId: 'fighting-style' },
      repeatable: false,
    });
    expect(byId(profile.feats, 'alert').prerequisite).toBeNull();
    expect(byId(profile.feats, 'magic-initiate').repeatable).toBe(true);
    expect(byId(profile.feats, 'skilled').repeatable).toBe(true);
  });
});

describe('currencies, experience and proficiency', () => {
  it('has the five coins valued in copper pieces', () => {
    expect(profile.currencies).toEqual([
      { id: 'cp', name: 'Pieza de cobre', abbreviation: 'pc', valueInBase: 1 },
      { id: 'sp', name: 'Pieza de plata', abbreviation: 'pp', valueInBase: 10 },
      { id: 'ep', name: 'Pieza de electro', abbreviation: 'pe', valueInBase: 50 },
      { id: 'gp', name: 'Pieza de oro', abbreviation: 'po', valueInBase: 100 },
      { id: 'pp', name: 'Pieza de platino', abbreviation: 'ppt', valueInBase: 1000 },
    ]);
  });

  it('has the experience table of the SRD for levels 1 to 20', () => {
    expect(profile.xpByLevel).toEqual([
      0, 300, 900, 2700, 6500, 14000, 23000, 34000, 48000, 64000, 85000, 100000, 120000, 140000,
      165000, 195000, 225000, 265000, 305000, 355000,
    ]);
  });

  it('has the proficiency bonus of the SRD for levels 1 to 20', () => {
    expect(profile.proficiencyBonusByLevel).toEqual([
      2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 6, 6, 6, 6,
    ]);
  });
});

describe('the Spanish text', () => {
  type Entry = { readonly name: string | Record<string, string>; readonly description?: string };
  const groups = Object.entries(glossary) as [string, Record<string, Entry>][];
  const englishOf = (id: string) =>
    id.replace(/-/g, ' ').replace(/^./, (letter) => letter.toUpperCase());

  /** Names that are the same in both languages, or proper names. */
  const sameInSpanish = new Set([
    'backgrounds.criminal',
    'conditions.invisible',
    'creatureTypes.celestial',
    'creatureTypes.elemental',
    'featureOptions.protector',
    'items.perfume',
    'items.vial',
    'monsters.aboleth',
    'monsters.ankheg',
    'monsters.archelon',
    'monsters.balor',
    'monsters.behir',
    'monsters.berserker',
    'monsters.bulette',
    'monsters.chuul',
    'monsters.couatl',
    'monsters.deva',
    'monsters.doppelganger',
    'monsters.dretch',
    'monsters.ettercap',
    'monsters.ettin',
    'monsters.ghast',
    'monsters.glabrezu',
    'monsters.gorgon',
    'monsters.grick',
    'monsters.grimlock',
    'monsters.hezrou',
    'monsters.kraken',
    'monsters.lamia',
    'monsters.magmin',
    'monsters.marilith',
    'monsters.medusa',
    'monsters.merrow',
    'monsters.nalfeshnee',
    'monsters.noble',
    'monsters.oni',
    'monsters.otyugh',
    'monsters.planetar',
    'monsters.pteranodon',
    'monsters.quasit',
    'monsters.rakshasa',
    'monsters.remorhaz',
    'monsters.roc',
    'monsters.solar',
    'monsters.triceratops',
    'monsters.troll',
    'monsters.vrock',
    'monsters.xorn',
    'languages.celestial',
    'languages.goblin',
    'languages.infernal',
    'languages.primordial',
    'species.tiefling',
    'spells.geas',
    'spells.shillelagh',
    'spells.tsunami',
    'traits.trance',
  ]);

  it('has no glossary entry without a name', () => {
    for (const [, entries] of groups) {
      for (const entry of Object.values(entries)) {
        const forms = typeof entry.name === 'string' ? [entry.name] : Object.values(entry.name);
        expect(forms.length).toBeGreaterThan(0);
        for (const form of forms) {
          expect(form.length).toBeGreaterThan(0);
        }
      }
    }
  });

  it('translates every name except the whitelisted ones', () => {
    const untranslated = groups.flatMap(([group, entries]) =>
      Object.entries(entries)
        .filter(([id, entry]) => entry.name === englishOf(id))
        .map(([id]) => `${group}.${id}`)
        .filter((key) => !sameInSpanish.has(key)),
    );
    expect(untranslated).toEqual([]);
    for (const key of sameInSpanish) {
      const [group, id] = key.split('.');
      expect(groups.find(([name]) => name === group)?.[1][id ?? '']).toBeDefined();
    }
  });

  it('writes every description in Spanish and metric units', () => {
    const english = /\b(the|you|your|and|with|feet|foot|ft|lb|pounds)\b/i;
    const offenders = groups.flatMap(([group, entries]) =>
      Object.entries(entries)
        .filter(([, entry]) => entry.description !== undefined && english.test(entry.description))
        .map(([id]) => `${group}.${id}`),
    );
    expect(offenders).toEqual([]);
  });

  it('puts the Spanish names in the profile', () => {
    const names = [
      ...profile.species,
      ...profile.backgrounds,
      ...profile.feats,
      ...profile.items,
      ...profile.weapons,
      ...profile.armors,
    ].map((entry) => entry.name);
    expect(names.every((name) => name.length > 0)).toBe(true);
    expect(names).toContain('Enano');
    expect(names).toContain('Soldado');
    expect(names).toContain('Alerta');
  });
});
