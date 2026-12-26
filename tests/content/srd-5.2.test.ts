import { beforeAll, describe, expect, it } from 'vitest';
import { loadMonsterIndex, loadSrdLayer } from '../../src/content/srd-5.2';
import glossaryTerms from '../../src/content/srd-5.2/glossary.es.json';
import monsterTexts from '../../src/content/srd-5.2/glossary.monsters.es.json';
import type { RuleProfile } from '../../src/domain/rules/RuleProfile';
import { type ProfileLayer, resolveProfile } from '../../src/domain/rules/resolveProfile';
import featureHeadings from './srd-5.2/featureHeadings.json';
import { realFixes } from './srd-5.2/mapping/realFixes';

let layer: ProfileLayer;
let profile: RuleProfile;

beforeAll(async () => {
  layer = await loadSrdLayer();
  profile = resolveProfile([layer]);
});

const byId = <T extends { readonly id: string }>(list: readonly T[], id: string): T => {
  const found = list.find((entry) => entry.id === id);
  if (found === undefined) {
    throw new Error(`No entry "${id}"`);
  }
  return found;
};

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

describe('equipment', () => {
  it('has the weapons, armors and other items of the SRD', () => {
    expect(profile.weapons).toHaveLength(38);
    expect(profile.armors).toHaveLength(13);
    expect(profile.items).toHaveLength(131);
    expect(profile.itemCategories).toHaveLength(25);
    expect(profile.weaponProperties).toHaveLength(10);
    expect(profile.weaponMasteries).toHaveLength(8);
  });

  it('describes the longsword with metric weight and its mastery', () => {
    expect(byId(profile.weapons, 'longsword')).toEqual({
      id: 'longsword',
      name: 'Espada larga',
      categories: ['martial-melee-weapons', 'martial-weapons', 'melee-weapons', 'weapons'],
      cost: { currencyId: 'gp', amount: 15 },
      weight: 1.5,
      bundleSize: 1,
      category: 'martial',
      ranged: false,
      damage: '1d8',
      versatileDamage: '1d10',
      damageType: 'slashing',
      properties: ['versatile'],
      mastery: 'sap',
      range: null,
      thrownRange: null,
      ammunition: null,
    });
  });

  it('describes a bow with its ammunition and metric range', () => {
    expect(byId(profile.weapons, 'longbow')).toMatchObject({
      name: 'Arco largo',
      ranged: true,
      range: { normal: 45, long: 180 },
      ammunition: 'arrows',
      properties: ['ammunition', 'heavy', 'two-handed'],
    });
    expect(byId(profile.weapons, 'javelin')).toMatchObject({
      name: 'Jabalina',
      ranged: false,
      range: null,
      thrownRange: { normal: 9, long: 36 },
    });
  });

  it('describes the armors', () => {
    expect(byId(profile.armors, 'chain-mail')).toMatchObject({
      name: 'Cota de malla',
      category: 'heavy',
      baseAc: 16,
      dexCap: 0,
      strengthRequirement: 13,
      stealthDisadvantage: true,
      weight: 27.5,
      cost: { currencyId: 'gp', amount: 75 },
    });
    expect(byId(profile.armors, 'leather-armor')).toMatchObject({
      category: 'light',
      baseAc: 11,
      dexCap: null,
      strengthRequirement: null,
      stealthDisadvantage: false,
    });
    expect(byId(profile.armors, 'breastplate')).toMatchObject({ category: 'medium', dexCap: 2 });
    expect(byId(profile.armors, 'shield')).toMatchObject({ category: 'shield', baseAc: 2 });
  });

  it('puts the hide armor among the medium armors, as the SRD does', () => {
    expect(byId(profile.armors, 'hide-armor')).toMatchObject({
      category: 'medium',
      dexCap: 2,
      categories: ['armor', 'medium-armor'],
    });
  });

  it('holds in each of the seven packs what the SRD lists, in pieces and as heavy as the pack', () => {
    const packs = profile.items.filter(({ contents }) => contents !== undefined);
    expect(packs.map(({ id }) => id)).toEqual([
      'burglars-pack',
      'diplomat-pack',
      'dungeoneer-pack',
      'entertainers-pack',
      'explorers-pack',
      'priests-pack',
      'scholars-pack',
    ]);
    for (const pack of packs) {
      const held = (pack.contents ?? []).map(({ itemId, quantity }) => ({
        item: byId(profile.items, itemId),
        quantity,
      }));
      expect(held.every(({ item }) => item.bundleSize === 1)).toBe(true);
      const weight = held.reduce(
        (sum, { item, quantity }) => sum + (item.weight ?? 0) * quantity,
        0,
      );
      expect(weight, pack.id).toBe(pack.weight);
    }
    expect(byId(profile.items, 'explorers-pack').contents).toEqual([
      { itemId: 'backpack', quantity: 1 },
      { itemId: 'bedroll', quantity: 1 },
      { itemId: 'oil', quantity: 2 },
      { itemId: 'rations', quantity: 10 },
      { itemId: 'rope', quantity: 1 },
      { itemId: 'tinderbox', quantity: 1 },
      { itemId: 'torch', quantity: 10 },
      { itemId: 'waterskin', quantity: 1 },
    ]);
  });

  it('sells arrows twenty at a time and files every kind of tool under tools', () => {
    expect(byId(profile.items, 'arrows')).toMatchObject({ bundleSize: 20, weight: 0.5 });
    expect(byId(profile.items, 'disguise-kit').categories).toEqual([
      'adventuring-gear',
      'other-tools',
      'tools',
    ]);
    expect(byId(profile.items, 'lute').categories).toEqual(['musical-instruments', 'tools']);
    expect(byId(profile.items, 'dice').categories).toEqual(['gaming-sets', 'tools']);
    expect(byId(profile.items, 'smiths-tools').categories).toEqual(['artisans-tools', 'tools']);
    expect(profile.weapons.every((weapon) => (weapon.range === null) === !weapon.ranged)).toBe(
      true,
    );
  });

  it('names weapon properties and masteries', () => {
    expect(byId(profile.weaponProperties, 'finesse').name).toBe('Sutil');
    expect(byId(profile.weaponMasteries, 'sap').name).toBe('Debilitar');
  });

  it('keeps items without a weight or cost detail as null', () => {
    expect(byId(profile.items, 'dice')).toMatchObject({ name: 'Dados', weight: null });
    expect(byId(profile.items, 'rations')).toMatchObject({ name: 'Raciones', weight: 1 });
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

const glossary = { ...glossaryTerms, monsters: monsterTexts };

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

describe('classes', () => {
  const classOf = (id: string) => byId(profile.classes, id);
  const featureNames = (id: string, level: number) =>
    classOf(id)
      .features.filter((feature) => feature.level === level)
      .map((feature) => feature.name);

  it('has the twelve classes in Spanish', () => {
    expect(profile.classes.map((c) => c.name.masculine)).toEqual([
      'Bárbaro',
      'Bardo',
      'Clérigo',
      'Druida',
      'Guerrero',
      'Monje',
      'Paladín',
      'Explorador',
      'Pícaro',
      'Hechicero',
      'Brujo',
      'Mago',
    ]);
  });

  it('names every class and subclass in the three grammatical forms', () => {
    const named = profile.classes.flatMap((c) => [c.name, ...c.subclasses.map((s) => s.name)]);
    expect(named).toHaveLength(24);
    for (const name of named) {
      expect(Object.keys(name).sort()).toEqual(['feminine', 'masculine', 'neutral']);
      for (const form of Object.values(name)) {
        expect(form.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('has the feminine and neutral forms of the classes', () => {
    expect(profile.classes.map((c) => [c.name.feminine, c.name.neutral])).toEqual([
      ['Bárbara', 'Bárbare'],
      ['Barda', 'Barde'],
      ['Clériga', 'Clérigue'],
      ['Druida', 'Druida'],
      ['Guerrera', 'Guerrere'],
      ['Monja', 'Monje'],
      ['Paladina', 'Paladine'],
      ['Exploradora', 'Exploradore'],
      ['Pícara', 'Pícare'],
      ['Hechicera', 'Hechicere'],
      ['Bruja', 'Bruje'],
      ['Maga', 'Mague'],
    ]);
  });

  it('has the feminine and neutral forms of the subclasses', () => {
    const subclasses = profile.classes.flatMap((c) => c.subclasses);
    expect(subclasses.map((s) => [s.name.feminine, s.name.neutral])).toEqual([
      ['Senda del berserker', 'Senda del berserker'],
      ['Colegio del conocimiento', 'Colegio del conocimiento'],
      ['Dominio de la vida', 'Dominio de la vida'],
      ['Círculo de la tierra', 'Círculo de la tierra'],
      ['Campeona', 'Campeone'],
      ['Guerrera de la mano abierta', 'Guerrere de la mano abierta'],
      ['Juramento de entrega', 'Juramento de entrega'],
      ['Cazadora', 'Cazadore'],
      ['Ladrona', 'Ladrone'],
      ['Hechicería dracónica', 'Hechicería dracónica'],
      ['Patrón infernal', 'Patrón infernal'],
      ['Evocadora', 'Evocadore'],
    ]);
  });

  it('has one subclass per class, in Spanish', () => {
    expect(profile.classes.map((c) => c.subclasses.map((s) => s.name.masculine))).toEqual([
      ['Senda del berserker'],
      ['Colegio del conocimiento'],
      ['Dominio de la vida'],
      ['Círculo de la tierra'],
      ['Campeón'],
      ['Guerrero de la mano abierta'],
      ['Juramento de entrega'],
      ['Cazador'],
      ['Ladrón'],
      ['Hechicería dracónica'],
      ['Patrón infernal'],
      ['Evocador'],
    ]);
    expect(profile.classes.every((c) => c.subclassLevel === 3)).toBe(true);
  });

  it('has the tables over the twenty levels', () => {
    for (const characterClass of profile.classes) {
      expect(characterClass.weaponMasteryByLevel).toHaveLength(20);
      for (const column of characterClass.progression) {
        expect(column.values, `${characterClass.id} ${column.id}`).toHaveLength(20);
      }
      if (characterClass.spellcasting) {
        expect(characterClass.spellcasting.cantripsKnown).toHaveLength(20);
        expect(characterClass.spellcasting.spellsPrepared).toHaveLength(20);
        expect(characterClass.spellcasting.spellSlots).toHaveLength(20);
      }
    }
  });

  it('has features at every level from 1 to 4, and at 5 for all but the warlock', () => {
    for (const characterClass of profile.classes) {
      const levels = new Set(characterClass.features.map((f) => f.level));
      for (const level of [1, 2, 3, 4]) {
        expect(levels.has(level), `${characterClass.id} level ${level}`).toBe(true);
      }
      expect(levels.has(5), `${characterClass.id} level 5`).toBe(characterClass.id !== 'warlock');
    }
  });

  it('keeps the Spanish text of every feature of every level up to 20', () => {
    for (const characterClass of profile.classes) {
      const all = [
        ...characterClass.features,
        ...characterClass.subclasses.flatMap((subclass) => subclass.features),
      ];
      for (const feature of all) {
        expect(feature.description.length, `${feature.id} text`).toBeGreaterThan(20);
        expect(feature.level, feature.id).toBeGreaterThanOrEqual(1);
        expect(feature.level, feature.id).toBeLessThanOrEqual(20);
      }
    }
  });

  it('does not cut a feature text short after a page break or a table', () => {
    for (const characterClass of profile.classes) {
      const all = [
        ...characterClass.features,
        ...characterClass.subclasses.flatMap((subclass) => subclass.features),
      ];
      for (const feature of all) {
        const lastLine = feature.description.trimEnd().split('\n').at(-1) ?? '';
        const endsInTableRow = /^[^.!?]{1,120}$/.test(lastLine) && /\d|: /.test(lastLine);
        expect(/[.!?)]$/.test(lastLine) || endsInTableRow, `${feature.id} ends mid-sentence`).toBe(
          true,
        );
      }
    }
    const spellcasting = byId(classOf('sorcerer').features, 'sorcerer-spellcasting');
    expect(spellcasting.description).toContain('como conjuros de hechicero para ti.');
    const fightingStyle = byId(classOf('fighter').features, 'fighter-fighting-style');
    expect(fightingStyle.description).toContain(
      'Cada vez que subas un nivel de guerrero, puedes sustituir la dote que hayas elegido por otra dote de estilo de combate.',
    );
    expect(byId(profile.spells, 'teleport').description).toContain(
      'tabla “Resultado del teletransporte” y las explicaciones que la siguen.\nResultado',
    );
  });

  it('has the features of every class up to its level 20 capstone', () => {
    for (const characterClass of profile.classes) {
      const levels = characterClass.features.flatMap((feature) => feature.levels);
      expect(Math.max(...levels), characterClass.id).toBe(20);
      expect(levels.includes(19), `${characterClass.id} epic boon`).toBe(true);
      for (const subclass of characterClass.subclasses) {
        expect(subclass.features.length, subclass.id).toBeGreaterThanOrEqual(4);
      }
    }
  });

  it('names every feature as its Nivel N heading of the Spanish SRD', () => {
    const headings: Record<string, (string | number)[][]> = featureHeadings;
    const headingsOf = (features: readonly { level: number; name: string }[]) =>
      features
        .map((f): [number, string] => [f.level, f.name])
        .sort((a, b) => a[0] - b[0] || a[1].localeCompare(b[1], 'es'));
    const found: Record<string, (string | number)[][]> = {};
    for (const characterClass of profile.classes) {
      found[characterClass.id] = headingsOf(characterClass.features);
      for (const subclass of characterClass.subclasses) {
        found[subclass.id] = headingsOf(subclass.features);
      }
    }
    expect(Object.keys(found).sort()).toEqual(Object.keys(headings).sort());
    expect(found).toEqual(headings);
    expect(Object.values(found).flat()).toHaveLength(232);
  });

  it('names the features as the Spanish SRD does', () => {
    expect(featureNames('barbarian', 1)).toEqual([
      'Furia',
      'Defensa sin armadura',
      'Maestría con armas',
    ]);
    expect(featureNames('rogue', 1)).toEqual([
      'Pericia',
      'Ataque furtivo',
      'Jerga de ladrones',
      'Maestría con armas',
    ]);
    expect(featureNames('fighter', 1)).toEqual([
      'Estilo de combate',
      'Tomar aliento',
      'Maestría con armas',
    ]);
  });

  it('gives the sneak attack of the rogue as d6 dice', () => {
    expect(byId(classOf('rogue').progression, 'sneak-attack')).toEqual({
      id: 'sneak-attack',
      name: 'Ataque furtivo',
      unit: 'd6',
      values: [1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10],
    });
  });

  it('gives the effects that the Spanish text of each source states', () => {
    const effects = (id: string) => byId(profile.effects, id).effects;
    expect(profile.effects.map(({ id }) => id).sort()).toEqual([
      'alert',
      'barbarian-extra-attack',
      'barbarian-fast-movement',
      'barbarian-primal-champion',
      'barbarian-unarmored-defense',
      'bard-jack-of-all-trades',
      'blessed-warrior',
      'brave',
      'defense',
      'draconic-ancestor-black',
      'draconic-ancestor-blue',
      'draconic-ancestor-brass',
      'draconic-ancestor-bronze',
      'draconic-ancestor-copper',
      'draconic-ancestor-gold',
      'draconic-ancestor-green',
      'draconic-ancestor-red',
      'draconic-ancestor-silver',
      'draconic-ancestor-white',
      'draconic-sorcery-draconic-resilience',
      'druidic-warrior',
      'dwarven-resilience',
      'dwarven-toughness',
      'elven-lineage-wood-elf',
      'fey-ancestry',
      'fiendish-legacy-abyssal',
      'fiendish-legacy-chthonic',
      'fiendish-legacy-infernal',
      'fighter-extra-attack',
      'fighter-three-extra-attacks',
      'fighter-two-extra-attacks',
      'gnomish-cunning',
      'luck',
      'magician',
      'monk-body-and-mind',
      'monk-disciplined-survivor',
      'monk-extra-attack',
      'monk-unarmored-defense',
      'monk-unarmored-movement',
      'paladin-aura-of-protection',
      'paladin-extra-attack',
      'ranger-extra-attack',
      'ranger-roving',
      'relentless-endurance',
      'rogue-slippery-mind',
      'thaumaturge',
    ]);
    expect(effects('barbarian-unarmored-defense')).toEqual([
      { kind: 'unarmored-ac', abilities: ['con'], allowsShield: true },
    ]);
    expect(effects('monk-unarmored-defense')).toEqual([
      { kind: 'unarmored-ac', abilities: ['wis'], allowsShield: false },
    ]);
    expect(effects('barbarian-fast-movement')).toEqual([
      { kind: 'speed', addMetres: 3, unless: 'heavy-armor' },
    ]);
    expect(effects('draconic-sorcery-draconic-resilience')).toEqual([
      { kind: 'max-hp', perLevel: 1, scope: 'class' },
      { kind: 'unarmored-ac', abilities: ['cha'], allowsShield: true },
    ]);
    expect(effects('dwarven-toughness')).toEqual([
      { kind: 'max-hp', perLevel: 1, scope: 'character' },
    ]);
    expect(effects('elven-lineage-wood-elf')).toEqual([{ kind: 'base-speed', metres: 10.5 }]);
    expect(effects('alert')).toEqual([{ kind: 'initiative', add: 'proficiency' }]);
    expect(effects('defense')).toEqual([{ kind: 'ac-bonus', value: 1, when: 'armored' }]);
    expect(effects('bard-jack-of-all-trades')).toEqual([{ kind: 'half-proficiency-unskilled' }]);
    expect(
      [
        'barbarian-extra-attack',
        'fighter-extra-attack',
        'fighter-two-extra-attacks',
        'fighter-three-extra-attacks',
        'monk-extra-attack',
        'paladin-extra-attack',
        'ranger-extra-attack',
      ].map((id) => effects(id)),
    ).toEqual([
      [{ kind: 'extra-attack', attacks: 2 }],
      [{ kind: 'extra-attack', attacks: 2 }],
      [{ kind: 'extra-attack', attacks: 3 }],
      [{ kind: 'extra-attack', attacks: 4 }],
      [{ kind: 'extra-attack', attacks: 2 }],
      [{ kind: 'extra-attack', attacks: 2 }],
      [{ kind: 'extra-attack', attacks: 2 }],
    ]);
    expect(effects('barbarian-primal-champion')).toEqual([
      { kind: 'ability-increase', abilities: ['str', 'con'], value: 4, max: 25 },
    ]);
    expect(effects('monk-body-and-mind')).toEqual([
      { kind: 'ability-increase', abilities: ['dex', 'wis'], value: 4, max: 25 },
    ]);
    expect(effects('monk-disciplined-survivor')).toEqual([
      { kind: 'save-proficiency', abilities: 'all' },
    ]);
    expect(effects('rogue-slippery-mind')).toEqual([
      { kind: 'save-proficiency', abilities: ['wis', 'cha'] },
    ]);
    expect(effects('paladin-aura-of-protection')).toEqual([
      { kind: 'save-bonus', ability: 'cha', minimum: 1 },
    ]);
    expect(effects('ranger-roving')).toEqual([
      { kind: 'speed', addMetres: 3, unless: 'heavy-armor' },
    ]);
    expect(effects('monk-unarmored-movement')).toEqual([
      { kind: 'speed-column', progressionId: 'unarmored-movement', unless: 'armor' },
    ]);
    expect(effects('thaumaturge')).toEqual([
      { kind: 'skill-bonus', skillIds: ['arcana', 'religion'], ability: 'wis', minimum: 1 },
      { kind: 'extra-cantrips', count: 1, listClassId: null },
    ]);
    expect(effects('blessed-warrior')).toEqual([
      { kind: 'extra-cantrips', count: 2, listClassId: 'cleric' },
    ]);
    expect(effects('druidic-warrior')).toEqual([
      { kind: 'extra-cantrips', count: 2, listClassId: 'druid' },
    ]);
    expect(effects('magician')).toEqual([
      { kind: 'skill-bonus', skillIds: ['arcana', 'nature'], ability: 'wis', minimum: 1 },
      { kind: 'extra-cantrips', count: 1, listClassId: null },
    ]);
    expect(effects('dwarven-resilience')).toEqual([
      { kind: 'resistance', damageTypeId: 'poison' },
      { kind: 'condition-save-advantage', conditionId: 'poisoned' },
    ]);
    expect(effects('fey-ancestry')).toEqual([
      { kind: 'condition-save-advantage', conditionId: 'charmed' },
    ]);
    expect(effects('brave')).toEqual([
      { kind: 'condition-save-advantage', conditionId: 'frightened' },
    ]);
    expect(effects('gnomish-cunning')).toEqual([
      { kind: 'save-advantage', abilities: ['int', 'wis', 'cha'] },
    ]);
    expect(effects('luck')).toEqual([{ kind: 'reroll-ones' }]);
    expect(effects('relentless-endurance')).toEqual([{ kind: 'endures' }]);
  });

  it.each(['dragonborn', 'tiefling'])('gives each lineage of the %s its resistance', (id) => {
    const options = byId(profile.species, id).choices.flatMap((choice) =>
      choice.kind === 'lineage' ? choice.options : [],
    );
    expect(options.length).toBeGreaterThan(0);
    for (const option of options) {
      const [effect, ...more] = byId(profile.effects, option.id).effects;
      const type = profile.damageTypes.find(
        (one) => effect?.kind === 'resistance' && one.id === effect.damageTypeId,
      );
      expect(more).toEqual([]);
      expect(option.description.toLowerCase()).toContain(type?.name.toLowerCase());
    }
  });

  it('describes the barbarian', () => {
    expect(classOf('barbarian')).toMatchObject({
      hitDie: 12,
      primaryAbilities: ['str'],
      savingThrows: ['str', 'con'],
      armorProficiencies: ['light', 'medium', 'shield'],
      weaponProficiencies: { categories: ['simple', 'martial'], weaponIds: [] },
      spellcasting: null,
      abilityScoreImprovementLevels: [4, 8, 12, 16],
    });
    expect(classOf('barbarian').skillChoices.count).toBe(2);
    expect(byId(classOf('barbarian').progression, 'rages').values.slice(0, 3)).toEqual([2, 2, 3]);
  });

  it('gives the monk and the rogue the weapons the Spanish SRD expands to', () => {
    const weaponsOf = (wanted: (properties: readonly string[]) => boolean) =>
      profile.weapons
        .filter((w) => w.category === 'martial' && wanted(w.properties))
        .map((w) => w.id)
        .sort();
    expect(profile.mechanicsId).toBe('srd-5.2');
    expect(classOf('monk').weaponProficiencies.categories).toEqual(['simple']);
    expect([...classOf('monk').weaponProficiencies.weaponIds].sort()).toEqual(
      weaponsOf((p) => p.includes('light')),
    );
    expect(classOf('rogue').weaponProficiencies.categories).toEqual(['simple']);
    expect([...classOf('rogue').weaponProficiencies.weaponIds].sort()).toEqual(
      weaponsOf((p) => p.includes('finesse') || p.includes('light')),
    );
  });

  it('gives the monk the unarmored movement in metres', () => {
    const movement = byId(classOf('monk').progression, 'unarmored-movement');
    expect(movement.unit).toBe('metres');
    expect(movement.values.slice(0, 6)).toEqual([0, 3, 3, 3, 3, 4.5]);
  });

  it('lets the warlock recover its spell slots with a short rest', () => {
    expect(classOf('warlock').spellcasting?.recoversOnShortRest).toBe(true);
    expect(classOf('wizard').spellcasting?.recoversOnShortRest).toBe(false);
    expect(classOf('fighter').spellcasting).toBeNull();
  });

  it('gives the weapon mastery counts the Spanish SRD lists', () => {
    expect(classOf('fighter').weaponMasteryByLevel.slice(0, 4)).toEqual([3, 3, 3, 4]);
    expect(classOf('barbarian').weaponMasteryByLevel.slice(0, 4)).toEqual([2, 2, 2, 3]);
    expect(classOf('rogue').weaponMasteryByLevel.every((n) => n === 2)).toBe(true);
    expect(classOf('wizard').weaponMasteryByLevel.every((n) => n === 0)).toBe(true);
  });

  it('has the starting equipment fixed against the Spanish SRD', () => {
    expect(classOf('monk').startingEquipment[0]).toEqual({
      id: 'a',
      items: [
        { itemId: 'spear', quantity: 1 },
        { itemId: 'dagger', quantity: 5 },
        { chosenTool: true, quantity: 1 },
        { itemId: 'explorers-pack', quantity: 1 },
      ],
      money: { currencyId: 'gp', amount: 11 },
    });
    expect(classOf('wizard').startingEquipment[0]?.items[1]).toEqual({
      itemId: 'quarterstaff',
      quantity: 1,
      note: 'canalizador arcano',
    });
    expect(classOf('fighter').startingEquipment.map((p) => p.id)).toEqual(['a', 'b', 'c']);
  });

  it('models the picks of the features', () => {
    const feature = (classId: string, id: string) => byId(classOf(classId).features, id);
    expect(feature('cleric', 'cleric-divine-order').choices[0]).toMatchObject({
      kind: 'options',
      options: [{ name: 'Protector' }, { name: 'Taumaturgo' }],
    });
    expect(feature('warlock', 'warlock-eldritch-invocations').choices[0]).toMatchObject({
      countProgressionId: 'eldritch-invocations',
    });
    expect(feature('rogue', 'rogue-expertise').choices).toHaveLength(1);
    expect(feature('ranger', 'ranger-expertise').choices).toHaveLength(1);
    expect(byId(classOf('fighter').subclasses, 'champion').features.map((f) => f.id)).toContain(
      'champion-additional-fighting-style',
    );
  });

  it('counts the metamagic options of the sorcerer by level, 2 then 4 then 6', () => {
    const metamagic = byId(classOf('sorcerer').progression, 'metamagic');
    expect(metamagic).toEqual({
      id: 'metamagic',
      name: 'Metamagia',
      unit: 'count',
      values: [0, 2, 2, 2, 2, 2, 2, 2, 2, 4, 4, 4, 4, 4, 4, 4, 6, 6, 6, 6],
    });
    const choice = byId(classOf('sorcerer').features, 'sorcerer-metamagic').choices[0];
    expect(choice).toMatchObject({ countProgressionId: 'metamagic' });
  });

  it('writes the late class features in full', () => {
    const text = (classId: string, id: string) => byId(classOf(classId).features, id).description;
    expect(text('barbarian', 'barbarian-primal-champion')).toBe(
      'Encarnas un poder primigenio. Tus puntuaciones de Fuerza y Constitución aumentan en 4, hasta un máximo de 25.',
    );
    expect(text('wizard', 'wizard-spell-mastery')).toContain('conjuro de nivel 1');
    expect(text('rogue', 'rogue-reliable-talent')).toMatch(/por un 10\.$/);
    expect(text('druid', 'druid-archdruid')).toContain('Longevidad.');
    expect(text('druid', 'druid-archdruid')).not.toContain('Lista de conjuros');
    expect(text('warlock', 'warlock-eldritch-master')).toBe(
      'Cuando empleas tu rasgo Astucia mágica, recuperas todos los espacios de conjuro utilizados de Magia del pacto.',
    );
    expect(text('sorcerer', 'sorcerer-arcane-apotheosis')).toBe(
      'Mientras tengas activo el rasgo Hechicería innata, puedes usar una opción de metamagia en cada uno de tus turnos sin gastar puntos de hechicería.',
    );
    const land = byId(classOf('druid').subclasses, 'circle-of-the-land');
    expect(byId(land.features, 'land-natures-ward').description).toContain(
      'Protección de la naturaleza (tipo de terreno: resistencia)\nÁrido: Fuego\nPolar: Frío\nTemplado: Relámpago\nTropical: Veneno',
    );
  });

  it('gives the subclasses every always prepared spell row, whatever the spell level', () => {
    const rows = (classId: string, subclassId: string) =>
      byId(classOf(classId).subclasses, subclassId).alwaysPreparedSpells;
    expect(rows('cleric', 'life-domain')).toEqual([
      { level: 3, spellIds: ['aid', 'bless', 'cure-wounds', 'lesser-restoration'] },
      { level: 5, spellIds: ['mass-healing-word', 'revivify'] },
      { level: 7, spellIds: ['aura-of-life', 'death-ward'] },
      { level: 9, spellIds: ['mass-cure-wounds', 'greater-restoration'] },
    ]);
    expect(rows('paladin', 'oath-of-devotion')).toEqual([
      { level: 3, spellIds: ['shield-of-faith', 'protection-from-evil-and-good'] },
      { level: 5, spellIds: ['aid', 'zone-of-truth'] },
      { level: 9, spellIds: ['dispel-magic', 'beacon-of-hope'] },
      { level: 13, spellIds: ['guardian-of-faith', 'freedom-of-movement'] },
      { level: 17, spellIds: ['commune', 'flame-strike'] },
    ]);
    expect(rows('warlock', 'fiend-patron')).toEqual([
      { level: 3, spellIds: ['burning-hands', 'command', 'scorching-ray', 'suggestion'] },
      { level: 5, spellIds: ['fireball', 'stinking-cloud'] },
      { level: 7, spellIds: ['fire-shield', 'wall-of-fire'] },
      { level: 9, spellIds: ['geas', 'insect-plague'] },
    ]);
    expect(rows('sorcerer', 'draconic-sorcery')).toEqual([
      { level: 3, spellIds: ['dragons-breath', 'alter-self', 'chromatic-orb', 'command'] },
      { level: 5, spellIds: ['fear', 'fly'] },
      { level: 7, spellIds: ['charm-monster', 'arcane-eye'] },
      { level: 9, spellIds: ['legend-lore', 'summon-dragon'] },
    ]);
    const others = profile.classes.flatMap((c) =>
      c.subclasses.filter(
        (s) =>
          ![
            'life-domain',
            'circle-of-the-land',
            'oath-of-devotion',
            'fiend-patron',
            'draconic-sorcery',
          ].includes(s.id),
      ),
    );
    expect(others).toHaveLength(7);
    for (const subclass of others) {
      expect(subclass.alwaysPreparedSpells).toEqual([]);
    }
    const total = profile.classes
      .flatMap((c) => c.subclasses)
      .reduce((sum, subclass) => sum + subclass.alwaysPreparedSpells.length, 0);
    expect(total).toBe(33);
  });

  it('keeps every row of the subclass spells of the fix data, each spell known to the profile', () => {
    const spellIds = new Set(profile.spells.map((spell) => spell.id));
    const kept = Object.fromEntries(
      profile.classes
        .flatMap((c) => c.subclasses)
        .filter((subclass) => subclass.alwaysPreparedSpells.length > 0)
        .map((subclass) => [subclass.id, subclass.alwaysPreparedSpells]),
    );
    expect(kept).toEqual(realFixes.subclassSpells);
    for (const rows of Object.values(kept)) {
      for (const id of rows.flatMap((row) => row.spellIds)) {
        expect(spellIds.has(id), id).toBe(true);
      }
    }
  });

  it('gives the Circle of the Land one spell table per terrain', () => {
    const land = byId(classOf('druid').subclasses, 'circle-of-the-land');
    const feature = byId(land.features, 'land-circle-of-the-land-spells');
    expect(feature.choices).toHaveLength(1);
    const [choice] = feature.choices;
    expect(choice?.kind).toBe('options');
    const terrains = (choice?.kind === 'options' ? choice.options : []).map((option) => option.id);
    expect(terrains).toEqual(['arid', 'polar', 'temperate', 'tropical']);
    expect(land.alwaysPreparedSpells.map(({ level, optionId }) => `${optionId}:${level}`)).toEqual([
      'arid:3',
      'arid:5',
      'arid:7',
      'arid:9',
      'polar:3',
      'polar:5',
      'polar:7',
      'polar:9',
      'temperate:3',
      'temperate:5',
      'temperate:7',
      'temperate:9',
      'tropical:3',
      'tropical:5',
      'tropical:7',
      'tropical:9',
    ]);
    expect(
      land.alwaysPreparedSpells.find((row) => row.optionId === 'polar' && row.level === 3)
        ?.spellIds,
    ).toEqual(['hold-person', 'fog-cloud', 'ray-of-frost']);
    expect(byId(profile.spells, 'fog-cloud').name).toBe('Nube de oscurecimiento');
  });

  it('lists the levels of the features that recur', () => {
    const levelsOf = (classId: string, id: string) => byId(classOf(classId).features, id).levels;
    expect(levelsOf('rogue', 'rogue-expertise')).toEqual([1, 6]);
    expect(levelsOf('sorcerer', 'sorcerer-metamagic')).toEqual([2, 10, 17]);
    expect(levelsOf('fighter', 'fighter-ability-score-improvement')).toEqual([4, 6, 8, 12, 14, 16]);
    expect(levelsOf('barbarian', 'barbarian-subclass')).toEqual([3, 6, 10, 14]);
    for (const characterClass of profile.classes) {
      for (const feature of characterClass.features) {
        expect(feature.levels[0], feature.id).toBe(feature.level);
        expect(
          [...feature.levels].sort((a, b) => a - b),
          feature.id,
        ).toEqual(feature.levels);
      }
    }
    expect(classOf('fighter').abilityScoreImprovementLevels).toEqual([4, 6, 8, 12, 14, 16]);
    expect(classOf('rogue').abilityScoreImprovementLevels).toEqual([4, 8, 10, 12, 16]);
  });

  it('gives the orders of the cleric and the druid their proficiencies, as their text says', () => {
    const orderOf = (classId: string, featureId: string) => {
      const [choice] = byId(classOf(classId).features, featureId).choices;
      return choice && 'options' in choice ? choice.options : [];
    };
    for (const option of [
      ...orderOf('cleric', 'cleric-divine-order'),
      ...orderOf('druid', 'druid-primal-order'),
    ]) {
      const heavy = /armaduras pesadas/.test(option.description);
      const medium = /armaduras medias/.test(option.description);
      expect(option.grants !== undefined, option.id).toBe(heavy || medium);
      if (option.grants) {
        expect(option.grants.armorCategories).toEqual([heavy ? 'heavy' : 'medium']);
        expect(option.grants.weaponCategories).toEqual(['martial']);
      }
    }
  });

  it('gives each invocation the prerequisite its text states', () => {
    const [choice] = byId(classOf('warlock').features, 'warlock-eldritch-invocations').choices;
    const options = choice && 'options' in choice ? choice.options : [];
    expect(options).toHaveLength(28);
    const nameOf = (id: string) => byId(options, id).name;
    for (const option of options) {
      const line = option.description.split('\n').find((l) => l.startsWith('Requisitos:'));
      const level = line?.match(/nivel (\d+)/)?.[1];
      const required = line?.match(/invocación ([^,.]+)/)?.[1];
      const prerequisite = option.prerequisite;
      expect(prerequisite?.level, option.id).toBe(level === undefined ? undefined : Number(level));
      expect(
        prerequisite?.optionId === undefined ? undefined : nameOf(prerequisite.optionId),
        option.id,
      ).toBe(required);
    }
  });

  it('lets the rogue pick the language besides thieves cant', () => {
    expect(byId(classOf('rogue').features, 'rogue-thieves-cant').choices).toEqual([
      { kind: 'language', id: 'language', count: 1 },
    ]);
  });

  it('names the warlock book and the invocations column as the Spanish SRD does', () => {
    expect(classOf('warlock').startingEquipment[0]?.items).toContainEqual({
      itemId: 'book',
      quantity: 1,
      note: 'de conocimiento oculto',
    });
    expect(byId(classOf('warlock').progression, 'eldritch-invocations').name).toBe(
      'Invocaciones sobrenaturales',
    );
  });
});

describe('the spell fix data', () => {
  it('names only subclasses, lineages and species of the profile', () => {
    const subclassIds = profile.classes.flatMap((c) => c.subclasses.map((sub) => sub.id));
    const lineageIds = profile.species.flatMap((species) =>
      species.choices.flatMap((choice) => (choice.kind === 'lineage' ? choice.options : [])),
    );
    expect(Object.keys(realFixes.subclassSpells).every((id) => subclassIds.includes(id))).toBe(
      true,
    );
    expect(Object.keys(realFixes.lineageSpells).sort()).toEqual(
      lineageIds
        .filter((option) => option.spells.length > 0)
        .map((option) => option.id)
        .sort(),
    );
    expect(Object.keys(realFixes.speciesSpells)).toEqual(['tiefling']);
  });
});

describe('spells', () => {
  const spellOf = (id: string) => byId(profile.spells, id);
  const ofLevel = (level: number) => profile.spells.filter((spell) => spell.level === level);
  const spellsOf = (classId: string, level: number) =>
    ofLevel(level).filter((spell) => spell.classes.includes(classId));

  it('has all the 339 spells of the SRD, with the count of each level', () => {
    const levels = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    expect(levels.map((level) => ofLevel(level).length)).toEqual([
      27, 57, 57, 42, 34, 38, 31, 20, 17, 16,
    ]);
    expect(profile.spells).toHaveLength(339);
    expect(new Set(profile.spells.map((spell) => spell.id)).size).toBe(339);
  });

  it('keeps the official Spanish names of the high-level spells', () => {
    expect(spellOf('wall-of-fire').name).toBe('Muro de fuego');
    expect(spellOf('wish').name).toBe('Deseo');
    expect(spellOf('true-resurrection').name).toBe('Resurrección verdadera');
    expect(spellOf('dimension-door').name).toBe('Puerta dimensional');
    expect(spellOf('meteor-swarm').name).toBe('Tormenta de meteoritos');
    expect(spellOf('power-word-kill').name).toBe('Palabra de poder: matar');
    expect(spellOf('time-stop').name).toBe('Parar el tiempo');
    expect(spellOf('geas').name).toBe('Geas');
  });

  it('keeps the casting data of the spells above level 3', () => {
    expect(spellOf('wish')).toMatchObject({
      level: 9,
      school: 'conjuration',
      classes: ['sorcerer', 'wizard'],
      castingTime: 'Acción',
      range: 'Lanzador',
      duration: 'Instantáneo',
    });
    expect(spellOf('wall-of-fire')).toMatchObject({
      level: 4,
      range: '36 m',
      duration: 'Concentración, hasta 1 minuto',
      concentration: true,
    });
    expect(spellOf('true-resurrection')).toMatchObject({
      level: 9,
      castingTime: '1 hora',
      range: 'Toque',
      duration: 'Instantáneo',
    });
    expect(spellOf('teleport').range).toBe('3 m');
    expect(spellOf('dimension-door').range).toBe('150 m');
    expect(spellOf('contact-other-plane').ritual).toBe(true);
    expect(spellOf('contact-other-plane').castingTime).toBe('1 minuto');
    expect(spellOf('dream').range).toBe('Especial');
    expect(spellOf('mirage-arcane').range).toBe('Vista');
    expect(spellOf('word-of-recall').range).toBe('1,5 m');
    expect(spellOf('plane-shift').range).toBe('Toque');
    expect(spellOf('astral-projection').range).toBe('3 m');
    expect(spellOf('meteor-swarm').range).toBe('1,5 km');
    expect(spellOf('project-image').range).toBe('750 km');
  });

  it('has a Spanish text for each spell of the profile and for no other', () => {
    expect(Object.keys(glossary.spells).sort()).toEqual(profile.spells.map((s) => s.id).sort());
  });

  it('names the schools in Spanish', () => {
    expect(profile.spellSchools).toEqual([
      { id: 'abjuration', name: 'Abjuración' },
      { id: 'conjuration', name: 'Conjuración' },
      { id: 'divination', name: 'Adivinación' },
      { id: 'enchantment', name: 'Encantamiento' },
      { id: 'evocation', name: 'Evocación' },
      { id: 'illusion', name: 'Ilusionismo' },
      { id: 'necromancy', name: 'Nigromancia' },
      { id: 'transmutation', name: 'Transmutación' },
    ]);
  });

  it('keeps the official Spanish names', () => {
    expect(spellOf('magic-missile').name).toBe('Proyectil mágico');
    expect(spellOf('fireball').name).toBe('Bola de fuego');
    expect(spellOf('cure-wounds').name).toBe('Curar heridas');
    expect(spellOf('mage-hand').name).toBe('Mano de mago');
    expect(spellOf('ray-of-frost').name).toBe('Rayo de escarcha');
    expect(spellOf('speak-with-animals').name).toBe('Hablar con los animales');
    expect(spellOf('dispel-magic').name).toBe('Disipar magia');
  });

  it('describes a spell in full', () => {
    expect(spellOf('fireball')).toEqual({
      id: 'fireball',
      name: 'Bola de fuego',
      level: 3,
      school: 'evocation',
      classes: ['sorcerer', 'wizard'],
      castingTime: 'Acción',
      range: '45 m',
      components: {
        verbal: true,
        somatic: true,
        material: 'una pelota de guano de murciélago y azufre',
      },
      duration: 'Instantáneo',
      concentration: false,
      ritual: false,
      description: expect.stringContaining('esfera de 6 m de radio'),
      higherLevel: 'El daño aumenta en 1d6 por cada nivel por encima de 3 que tenga el espacio.',
    });
  });

  it('gives each cantrip its upgrade and each other spell its slot text where the SRD does', () => {
    expect(spellOf('fire-bolt').higherLevel).toContain('5 (2d10)');
    expect(spellOf('mage-hand').higherLevel).toBeNull();
    expect(spellOf('magic-missile').higherLevel).toBe(
      'El conjuro crea un dardo adicional por cada nivel por encima de 1 que tenga el espacio.',
    );
    expect(ofLevel(0).filter((spell) => spell.higherLevel !== null)).toHaveLength(15);
    expect(profile.spells.filter((spell) => spell.higherLevel !== null)).toHaveLength(
      Object.values(glossary.spells).filter((text) => 'higherLevel' in text).length,
    );
  });

  it('writes every description and every text in Spanish, none empty', () => {
    for (const spell of profile.spells) {
      expect(spell.description.length, spell.id).toBeGreaterThan(40);
      expect(spell.name.length, spell.id).toBeGreaterThan(0);
      expect(spell.description, spell.id).not.toMatch(/\b(the|you|your|and|feet|foot)\b/i);
      expect(spell.description, spell.id).not.toMatch(/[\u00ad\t\u00a0]/);
    }
  });

  it('converts the ranges to metres, as the Spanish SRD writes them', () => {
    expect([...new Set(profile.spells.map((spell) => spell.range))].sort()).toEqual([
      '1,5 km',
      '1,5 m',
      '150 m',
      '18 m',
      '27 m',
      '3 m',
      '30 m',
      '36 m',
      '4,5 m',
      '45 m',
      '750 km',
      '9 m',
      '90 m',
      'Especial',
      'Ilimitado',
      'Lanzador',
      'Toque',
      'Vista',
    ]);
    expect(spellOf('magic-missile').range).toBe('36 m');
    expect(spellOf('mage-hand').range).toBe('9 m');
    expect(spellOf('cure-wounds').range).toBe('Toque');
    expect(spellOf('shield').range).toBe('Lanzador');
    expect(spellOf('fog-cloud').range).toBe('36 m');
    expect(spellOf('sending').range).toBe('Ilimitado');
    expect(spellOf('clairvoyance').range).toBe('1,5 km');
    expect(spellOf('thunderwave').range).toBe('Lanzador');
    expect(spellOf('thaumaturgy').range).toBe('9 m');
  });

  it('translates the durations and casting times', () => {
    expect([...new Set(profile.spells.map((spell) => spell.duration))].sort()).toEqual([
      '1 asalto',
      '1 día',
      '1 hora',
      '1 minuto',
      '10 días',
      '10 minutos',
      '24 horas',
      '30 días',
      '7 días',
      '8 horas',
      'Concentración, hasta 1 día',
      'Concentración, hasta 1 hora',
      'Concentración, hasta 1 minuto',
      'Concentración, hasta 10 minutos',
      'Concentración, hasta 2 horas',
      'Concentración, hasta 6 asaltos',
      'Concentración, hasta 8 horas',
      'Especial',
      'Hasta 1 hora',
      'Hasta 1 minuto',
      'Hasta 8 horas',
      'Hasta que sea disipado',
      'Hasta que sea disipado o se active',
      'Instantáneo',
    ]);
    expect([...new Set(profile.spells.map((spell) => spell.castingTime))].sort()).toEqual([
      '1 hora',
      '1 minuto',
      '10 minutos',
      '12 horas',
      '24 horas',
      '8 horas',
      'Acción',
      'Acción (sobrecrecimiento) u 8 horas (fertilización)',
      'Acción adicional',
      'Acción adicional, que realizas de inmediato tras acertar a un objetivo con un arma cuerpo a cuerpo o un ataque sin armas',
      'Acción adicional, que realizas de inmediato tras acertar a una criatura con un arma',
      'Acción adicional, que realizas de inmediato tras acertar a una criatura con un arma cuerpo a cuerpo o un ataque sin armas',
      'Reacción, que llevas a cabo cuando te acierta una tirada de ataque o eres el objetivo del conjuro proyectil mágico',
      'Reacción, que llevas a cabo cuando tú o una criatura que puedas ver a 18 m o menos de ti caigáis',
      'Reacción, que llevas a cabo cuando una criatura que puedas ver a 18 m o menos de ti lance un conjuro usando componentes verbales, somáticos o materiales',
      'Reacción, que llevas a cabo en respuesta a recibir daño de una criatura que puedas ver a 18 m o menos de ti',
    ]);
    expect(spellOf('bless').duration).toBe('Concentración, hasta 1 minuto');
    expect(spellOf('hex').castingTime).toBe('Acción adicional');
  });

  it('flags concentration and rituals', () => {
    expect(profile.spells.filter((spell) => spell.concentration)).toHaveLength(133);
    expect(profile.spells.filter((spell) => spell.ritual)).toHaveLength(29);
    for (const spell of profile.spells.filter((s) => s.concentration)) {
      expect(spell.duration, spell.id).toMatch(/^Concentración, hasta /);
    }
    for (const id of ['bless', 'haste', 'hold-person', 'fly', 'hex']) {
      expect(spellOf(id).concentration, id).toBe(true);
    }
    for (const id of ['detect-magic', 'alarm', 'augury', 'identify']) {
      expect(spellOf(id).ritual, id).toBe(true);
    }
    for (const id of ['fireball', 'magic-missile', 'cure-wounds', 'shield']) {
      expect(spellOf(id).concentration, id).toBe(false);
      expect(spellOf(id).ritual, id).toBe(false);
    }
    expect(spellOf('detect-magic').concentration).toBe(true);
    expect(spellOf('detect-magic').duration).toBe('Concentración, hasta 10 minutos');
    expect(spellOf('detect-magic').castingTime).toBe('Acción');
  });

  it('has a material text exactly where the spell has a material component', () => {
    const texts: Record<string, object> = glossary.spells;
    const withMaterial = profile.spells.filter((spell) => spell.components.material !== null);
    expect(withMaterial).toHaveLength(189);
    for (const spell of withMaterial) {
      expect(Object.hasOwn(texts[spell.id] ?? {}, 'material'), spell.id).toBe(true);
    }
    // The Spanish SRD says V, S, M; we follow the English original (likely a translation erratum).
    expect(spellOf('hypnotic-pattern').components).toEqual({
      verbal: false,
      somatic: true,
      material: 'una pizca de confeti',
    });
    expect(spellOf('mage-hand').components).toEqual({
      verbal: true,
      somatic: true,
      material: null,
    });
  });

  it('keeps the stat block of Find Steed and the table of Augury readable', () => {
    expect(spellOf('find-steed').description).toContain('Fue 18 (mod. +4, salv. +4)');
    expect(spellOf('find-steed').higherLevel).toBe(
      'Usa el nivel del espacio de conjuro para determinar el nivel del conjuro en el perfil.',
    );
    expect(spellOf('augury').description).toContain('Fortuna y desdicha: Buenos y malos');
  });

  it('has as many spells per class and level as the Spanish SRD class lists', () => {
    const counts = (classId: string) =>
      [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((l) => spellsOf(classId, l).length);
    // The SRD class tables leave out Phantasmal Force (bard, sorcerer, wizard) and Mind Spike
    // (sorcerer), whose own descriptions list those classes; the counts here include them.
    expect(counts('bard')).toEqual([10, 23, 23, 17, 10, 17, 8, 11, 6, 5]);
    expect(counts('cleric')).toEqual([7, 15, 17, 19, 9, 13, 11, 8, 5, 5]);
    expect(counts('druid')).toEqual([11, 18, 21, 13, 18, 15, 10, 6, 8, 4]);
    expect(counts('paladin')).toEqual([0, 13, 11, 6, 4, 4, 0, 0, 0, 0]);
    expect(counts('ranger')).toEqual([0, 13, 15, 12, 5, 3, 0, 0, 0, 0]);
    expect(counts('sorcerer')).toEqual([16, 21, 27, 21, 13, 12, 11, 8, 6, 5]);
    expect(counts('warlock')).toEqual([7, 12, 10, 11, 5, 7, 4, 4, 5, 7]);
    expect(counts('wizard')).toEqual([15, 30, 36, 29, 26, 24, 19, 15, 12, 12]);
    expect(spellOf('phantasmal-force').classes).toEqual(['bard', 'sorcerer', 'wizard']);
    expect(spellOf('mind-spike').classes).toContain('sorcerer');
  });

  it('lists the wizard cantrips as the Spanish SRD does', () => {
    const names = spellsOf('wizard', 0).map((spell) => spell.name);
    expect(names.sort((a, b) => a.localeCompare(b, 'es'))).toEqual([
      'Agarre electrizante',
      'Descarga de fuego',
      'Elementalismo',
      'Ilusión menor',
      'Impacto certero',
      'Luces danzantes',
      'Luz',
      'Mano de mago',
      'Mensaje',
      'Prestidigitación',
      'Rayo de escarcha',
      'Reparar',
      'Rociada venenosa',
      'Salpicadura ácida',
      'Toque helado',
    ]);
  });

  it('keeps the tables and stat blocks of the high-level spells readable', () => {
    expect(spellOf('confusion').description).toContain(
      '1: El objetivo no usa ninguna acción y emplea todo su movimiento',
    );
    expect(spellOf('confusion').description).toContain(
      '9–10: El objetivo elige su comportamiento.',
    );
    expect(spellOf('control-weather').description).toContain(
      'Temperatura (nivel: estado)\n1: Ola de calor',
    );
    expect(spellOf('creation').description).toContain('Gemas: 10 minutos');
    expect(spellOf('reincarnate').description).toContain('2: Dracónido');
    expect(spellOf('reincarnate').description).toContain('3: Elfo');
    expect(spellOf('reincarnate').description).toContain('8: Mediano');
    expect(spellOf('reincarnate').description).toContain('10: Tiefling');
    expect(spellOf('prismatic-wall').description).toContain(
      'Capas prismáticas (orden: efectos)\n1: Roja.',
    );
    expect(spellOf('prismatic-wall').description).toContain('\n7: Violeta.');
    expect(spellOf('prismatic-spray').description).toContain('8: Especial. Dos rayos');
    expect(spellOf('prismatic-spray').description).toContain(
      '7: Violeta. Si falla la tirada: El objetivo',
    );
    expect(spellOf('teleport').description).toContain(
      'Resultado del teletransporte (familiaridad: resultado)\nCírculo permanente: en el objetivo 01–00',
    );
    expect(spellOf('teleport').description).toContain(
      'Muy familiar: percance 01–05; área similar 06–13; lejos del objetivo 14–24; en el objetivo 25–00',
    );
    expect(spellOf('divine-word').description).toContain(
      '41–50: El objetivo tiene el estado de ensordecido',
    );
    expect(spellOf('scrying').description).toContain(
      'Parte del cuerpo, mechón de pelo o trozo de uña: −10',
    );
    for (const id of ['giant-insect', 'summon-dragon', 'animate-objects']) {
      expect(spellOf(id).description, id).toContain('Fue ');
      expect(spellOf(id).description, id).toMatch(/\nCar \d+ \(mod\. [+−]\d, salv\. [+−]\d\)\n/);
      expect(spellOf(id).description, id).not.toContain('MOD. SALV.');
    }
    expect(spellOf('summon-dragon').higherLevel).toBe(
      'Usa el nivel del espacio de conjuro para determinar el nivel del conjuro en el perfil.',
    );
    expect(spellOf('summon-dragon').description).toContain(
      'Idiomas: dracónico, entiende los idiomas que conozcas\nVD:',
    );
  });

  it('puts each description under its own spell, with no text of another page', () => {
    expect(spellOf('banishment').description).toMatch(
      /^Una criatura que puedas ver dentro del alcance deberá superar una tirada de salvación de Carisma o se teletransportará a un semiplano inofensivo/,
    );
    expect(spellOf('banishment').description).toMatch(/de criatura\.$/);
    expect(spellOf('banishment').higherLevel).toBe(
      'Puedes hacer objetivo a una criatura adicional por cada nivel por encima de 4 que tenga el espacio.',
    );
    for (const spell of profile.spells) {
      for (const text of [spell.description, spell.higherLevel ?? 'Texto.']) {
        expect(text, spell.id).toMatch(/^[A-ZÁÉÍÓÚÑ¿¡“«0-9•]/);
        expect(text.split('\n').at(-1), spell.id).toMatch(/[.:)”\]!?]$|: [^.]+$/);
      }
    }
  });

  it('puts each description under its own spell, with no text of the next page', () => {
    expect(spellOf('detect-thoughts').description).toMatch(
      /^Activas uno de los siguientes efectos/,
    );
    expect(spellOf('detect-thoughts').description).toContain('Leer pensamientos.');
    expect(spellOf('find-traps').description).toMatch(/trampa que detectas\.$/);
    expect(spellOf('find-traps').higherLevel).toBeNull();
  });

  it('gives every Magic Initiate list of the backgrounds cantrips and first-level spells', () => {
    const lists = profile.backgrounds
      .filter((background) => background.originFeat === 'magic-initiate')
      .map((background) => background.originFeatOption);
    expect(lists.sort()).toEqual(['cleric', 'wizard']);
    for (const classId of ['cleric', 'druid', 'wizard']) {
      expect(spellsOf(classId, 0).length, classId).toBeGreaterThanOrEqual(2);
      expect(spellsOf(classId, 1).length, classId).toBeGreaterThanOrEqual(1);
    }
  });

  it('gives the lineages and the tiefling their spells', () => {
    const lineage = (speciesId: string, optionId: string) => {
      const choice = byId(profile.species, speciesId).choices.find((c) => c.kind === 'lineage');
      return choice?.kind === 'lineage' ? byId(choice.options, optionId).spells : [];
    };
    expect(lineage('elf', 'elven-lineage-drow')).toEqual([
      { level: 1, spellId: 'dancing-lights' },
      { level: 3, spellId: 'faerie-fire' },
      { level: 5, spellId: 'darkness' },
    ]);
    expect(lineage('elf', 'elven-lineage-high-elf').map((s) => s.spellId)).toEqual([
      'prestidigitation',
      'detect-magic',
      'misty-step',
    ]);
    expect(lineage('elf', 'elven-lineage-wood-elf').map((s) => s.spellId)).toEqual([
      'druidcraft',
      'longstrider',
      'pass-without-trace',
    ]);
    expect(lineage('gnome', 'gnomish-lineage-forest-gnome').map((s) => s.spellId)).toEqual([
      'minor-illusion',
      'speak-with-animals',
    ]);
    expect(lineage('gnome', 'gnomish-lineage-rock-gnome').map((s) => s.spellId)).toEqual([
      'mending',
      'prestidigitation',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-abyssal').map((s) => s.spellId)).toEqual([
      'poison-spray',
      'ray-of-sickness',
      'hold-person',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-chthonic').map((s) => s.spellId)).toEqual([
      'chill-touch',
      'false-life',
      'ray-of-enfeeblement',
    ]);
    expect(lineage('tiefling', 'fiendish-legacy-infernal').map((s) => s.spellId)).toEqual([
      'fire-bolt',
      'hellish-rebuke',
      'darkness',
    ]);
    expect(lineage('dragonborn', 'draconic-ancestor-red')).toEqual([]);
    expect(byId(profile.species, 'tiefling').spells).toEqual([
      { level: 1, spellId: 'thaumaturgy' },
    ]);
    const withSpells = profile.species.filter((species) => species.spells.length > 0);
    expect(withSpells.map((species) => species.id)).toEqual(['tiefling']);
  });
});

describe('magic items', () => {
  const item = (id: string) => byId(profile.magicItems, id);

  it('has the 258 magic items of the SRD, with 9 categories and 7 rarities', () => {
    expect(profile.magicItems).toHaveLength(258);
    expect(profile.magicItemCategories).toHaveLength(9);
    expect(profile.magicItemRarities.map(({ id }) => id)).toEqual([
      'common',
      'uncommon',
      'rare',
      'very-rare',
      'legendary',
      'artifact',
      'varies',
    ]);
  });

  it('names known items in Spanish', () => {
    expect(item('bag-of-holding').name).toBe('Bolsa de contención');
    expect(item('potions-of-healing').name).toBe('Pociones de curación');
    expect(item('cloak-of-protection').name).toBe('Capa de protección');
    expect(item('vorpal-sword').name).toBe('Espada vorpal');
    expect(item('ring-of-invisibility').name).toBe('Anillo de invisibilidad');
  });

  it('has a name and a text for every item', () => {
    expect(profile.magicItems.filter(({ name }) => name.trim() === '')).toEqual([]);
    expect(profile.magicItems.filter(({ description }) => description.trim() === '')).toEqual([]);
  });

  it('counts the items by category', () => {
    const count = (category: string) =>
      profile.magicItems.filter((entry) => entry.category === category).length;
    expect(count('wondrous-item')).toBe(127);
    expect(count('weapon')).toBe(33);
    expect(count('potion')).toBe(24);
    expect(count('ring')).toBe(22);
    expect(count('armor')).toBe(19);
    expect(count('wand')).toBe(13);
    expect(count('staff')).toBe(12);
    expect(count('rod')).toBe(7);
    expect(count('scroll')).toBe(1);
  });

  it('knows the rarity of known items', () => {
    expect(item('bag-of-holding').rarity).toBe('uncommon');
    expect(item('vorpal-sword').rarity).toBe('legendary');
    expect(item('ring-of-invisibility').rarity).toBe('legendary');
    expect(item('dwarven-thrower').rarity).toBe('very-rare');
    expect(item('staff-of-the-woodlands').rarity).toBe('rare');
    expect(item('spell-scroll').rarity).toBe('varies');
  });

  it('has 13 items of variable rarity, 9 of them with 33 versions', () => {
    expect(profile.magicItems.filter(({ rarity }) => rarity === 'varies')).toHaveLength(13);
    const versioned = profile.magicItems.filter(({ variants }) => variants.length > 0);
    expect(versioned.map(({ id }) => id)).toEqual([
      'ammunition',
      'armor',
      'belt-of-giant-strength',
      'horn-of-valhalla',
      'potion-of-giant-strength',
      'potions-of-healing',
      'shield',
      'wand-of-the-war-mage',
      'weapon',
    ]);
    expect(versioned.flatMap(({ variants }) => variants)).toHaveLength(33);
  });

  it('gives each version its own rarity', () => {
    expect(item('weapon').variants).toEqual([
      { id: 'weapon-1', name: 'Arma +1', rarity: 'uncommon' },
      { id: 'weapon-2', name: 'Arma +2', rarity: 'rare' },
      { id: 'weapon-3', name: 'Arma +3', rarity: 'very-rare' },
    ]);
    expect(item('potions-of-healing').variants.map(({ rarity }) => rarity)).toEqual([
      'common',
      'uncommon',
      'rare',
      'very-rare',
    ]);
  });

  it('says whether it needs attunement and by whom', () => {
    expect(item('bag-of-holding').attunement).toBeNull();
    expect(item('cloak-of-protection').attunement).toEqual({ restriction: null });
    expect(item('hat-of-many-spells').attunement).toEqual({ restriction: 'un mago' });
    expect(item('holy-avenger').attunement).toEqual({ restriction: 'un paladín' });
    expect(item('staff-of-the-woodlands').attunement).toEqual({ restriction: 'un druida' });
    expect(item('staff-of-the-magi').attunement).toEqual({
      restriction: 'un brujo, hechicero o mago',
    });
    expect(profile.magicItems.filter(({ attunement }) => attunement !== null)).toHaveLength(140);
    expect(
      profile.magicItems.filter(({ attunement }) => attunement?.restriction != null),
    ).toHaveLength(21);
  });

  it('points to the item of the profile it is made from', () => {
    expect(item('vorpal-sword').base).toEqual({
      itemIds: ['glaive', 'greatsword', 'longsword', 'scimitar'],
      description: null,
    });
    expect(item('weapon').base).toEqual({
      itemIds: [],
      description: 'cualquiera sencilla o marcial',
    });
    expect(item('bag-of-holding').base).toBeNull();
  });

  it('flattens the tables of the descriptions into lines', () => {
    expect(item('hat-of-many-spells').description).toContain('\n(1d100: Efecto)\n01–50: ');
    expect(item('hat-of-many-spells').description).toContain('\n61–65: ');
    expect(item('apparatus-of-the-crab').description).toContain(
      '\nPalancas del aparato del crustáceo (',
    );
    expect(item('figurine-of-wondrous-power').description).toContain(
      '\nFue 14 (mod. +2, salv. +2)\nDes 13 (mod. +1, salv. +1)\n',
    );
    expect(item('mysterious-deck').description).toContain('\nCar 16 (mod. +3, salv. +3)\n');
    expect(item('mysterious-deck').description).not.toContain('Característica: Puntuación');
    expect(item('bag-of-beans').description).toContain('\n21–30: ');
  });
});

describe('poisons', () => {
  const poison = (id: string) => byId(profile.poisons, id);

  it('has the 14 poisons of the SRD and 4 types', () => {
    expect(profile.poisons).toHaveLength(14);
    expect(profile.poisonTypes.map(({ name }) => name)).toEqual([
      'De contacto',
      'Ingerido',
      'Inhalado',
      'Por herida',
    ]);
  });

  it('gives name, type and price in gold of known poisons', () => {
    expect(poison('assassins-blood')).toMatchObject({
      name: 'Sangre de asesino',
      type: 'ingested',
      cost: { currencyId: 'gp', amount: 150 },
    });
    expect(poison('purple-worm-poison')).toMatchObject({
      name: 'Veneno de gusano púrpura',
      type: 'injury',
      cost: { currencyId: 'gp', amount: 2000 },
    });
  });

  it('has a text for every poison', () => {
    expect(profile.poisons.filter(({ description }) => description.trim() === '')).toEqual([]);
  });
});

describe('monsters', () => {
  const monster = (id: string) => byId(profile.monsters, id);
  const texts = (id: string) => {
    const { traits, actions, bonusActions, reactions, legendaryActions } = monster(id);
    return [
      ...traits,
      ...actions,
      ...bonusActions,
      ...reactions,
      ...(legendaryActions?.actions ?? []),
    ];
  };

  it('has the 330 stat blocks of the Spanish SRD, counted by their headings', () => {
    expect(profile.monsters).toHaveLength(330);
    expect(new Set(profile.monsters.map(({ id }) => id)).size).toBe(330);
  });

  it('has an index by id that matches the monsters', async () => {
    const ids = profile.monsters.map(({ id }) => id).sort((a, b) => a.localeCompare(b, 'en'));
    const index = await loadMonsterIndex();
    expect(index.map(({ id }) => id)).toEqual(ids);
    expect(index.find(({ id }) => id === 'adult-red-dragon')).toEqual({
      id: 'adult-red-dragon',
      name: 'Dragón rojo adulto',
      challengeRating: 17,
      type: 'dragon',
      sizes: ['huge'],
      swarmSize: null,
    });
    for (const entry of index) {
      expect(entry.name).toBe(monster(entry.id).name);
      expect(entry.challengeRating).toBe(monster(entry.id).challenge.rating);
    }
  });

  it('names known monsters in Spanish', () => {
    expect(monster('adult-red-dragon').name).toBe('Dragón rojo adulto');
    expect(monster('ancient-gold-dragon').name).toBe('Dragón de oro anciano');
    expect(monster('lich').name).toBe('Liche');
    expect(monster('goblin-warrior').name).toBe('Guerrero goblin');
    expect(monster('brown-bear').name).toBe('Oso pardo');
    expect(monster('tarrasque').name).toBe('Tarasca');
    expect(monster('octopus').name).toBe('Pulpo');
    expect(monster('werewolf').name).toBe('Hombre lobo');
  });

  it('gives the challenge, the experience and the proficiency bonus of known monsters', () => {
    expect(monster('adult-red-dragon').challenge).toEqual({
      rating: 17,
      xp: 18000,
      xpInLair: 20000,
    });
    expect(monster('adult-red-dragon').proficiencyBonus).toBe(6);
    expect(monster('tarrasque').challenge).toEqual({ rating: 30, xp: 155000, xpInLair: null });
    expect(monster('goblin-warrior').challenge).toEqual({ rating: 0.25, xp: 50, xpInLair: null });
    expect(monster('octopus').challenge.rating).toBe(0);
  });

  it('gives the stat block of a red dragon in metres', () => {
    expect(monster('adult-red-dragon')).toMatchObject({
      armorClass: 19,
      initiative: { modifier: 12, score: 22 },
      hitPoints: { average: 256, formula: '19d12 + 133' },
      sizes: ['huge'],
      type: 'dragon',
      alignment: 'caótico malvado',
      passivePerception: 23,
    });
    expect(monster('adult-red-dragon').speeds).toEqual([
      { modeId: 'walk', metres: 12, hover: false, note: null },
      { modeId: 'climb', metres: 12, hover: false, note: null },
      { modeId: 'fly', metres: 24, hover: false, note: null },
    ]);
    expect(monster('adult-red-dragon').damageImmunities).toEqual([{ damageTypeId: 'fire' }]);
  });

  it('gives its legendary actions to every adult and ancient dragon and to no young one', () => {
    const chromatic = ['black', 'blue', 'green', 'red', 'white'];
    const metallic = ['brass', 'bronze', 'copper', 'gold', 'silver'];
    for (const colour of [...chromatic, ...metallic]) {
      for (const age of ['adult', 'ancient']) {
        const legendary = monster(`${age}-${colour}-dragon`).legendaryActions;
        expect(legendary?.actions).toHaveLength(3);
        expect(legendary?.description).toContain(
          'Usos de acciones legendarias: 3 (4 en la guarida)',
        );
      }
      expect(monster(`young-${colour}-dragon`).legendaryActions).toBeNull();
    }
    expect(monster('tarrasque').legendaryActions?.actions).toHaveLength(2);
  });

  it('keeps the forms the data lists apart as one monster', () => {
    for (const id of ['werewolf', 'wereboar', 'werebear', 'wererat', 'weretiger', 'vampire']) {
      expect(monster(id).sizes).toEqual(['medium', 'small']);
    }
    expect(monster('werewolf').speeds).toEqual([
      { modeId: 'walk', metres: 9, hover: false, note: null },
      { modeId: 'walk', metres: 12, hover: false, note: 'solo en forma de lobo' },
    ]);
    expect(profile.monsters.some(({ id }) => id.startsWith('werewolf-'))).toBe(false);
  });

  it('has a text for every action of every monster', () => {
    const empty = profile.monsters.flatMap(({ id }) =>
      texts(id)
        .filter(({ name, description }) => name.trim() === '' || description.trim() === '')
        .map(() => id),
    );
    expect(empty).toEqual([]);
  });

  it('has no soft hyphen, no no-break space and no page number in any text', () => {
    const offenders = profile.monsters.filter(
      (entry) =>
        /[\u00AD\u00A0]/.test(JSON.stringify(entry)) ||
        [...texts(entry.id), { description: entry.legendaryActions?.description ?? '' }].some(
          ({ description }) => /(^|\n)\d+(\n|$)/.test(description),
        ),
    );
    expect(offenders.map(({ id }) => id)).toEqual([]);
  });

  it('has no text that starts with punctuation, no colon glued to what follows and no digit glued to a name', () => {
    const entries = profile.monsters.flatMap(({ id, legendaryActions }) => [
      ...texts(id).map((entry) => ({ id, ...entry })),
      { id, name: '', description: legendaryActions?.description ?? '' },
    ]);
    expect(entries.filter(({ description }) => /^[\s.,;:]/.test(description))).toEqual([]);
    expect(entries.filter(({ description }) => /:\S/.test(description))).toEqual([]);
    expect(entries.filter(({ name }) => /\p{Ll}\d/u.test(name))).toEqual([]);
  });

  it('writes the texts in Spanish and metric units', () => {
    const english = /\b(the|you|your|and|with|feet|foot|ft|lb|pounds)\b/i;
    const offenders = profile.monsters.filter(({ id }) =>
      texts(id).some(({ description }) => english.test(description)),
    );
    expect(offenders.map(({ id }) => id)).toEqual([]);
  });

  it('gives each monster six abilities and a modifier that follows its score', () => {
    for (const { id, abilities } of profile.monsters) {
      expect(
        abilities.map(({ abilityId }) => abilityId),
        id,
      ).toEqual(['str', 'dex', 'con', 'int', 'wis', 'cha']);
      for (const { score, modifier } of abilities) {
        expect(modifier).toBe(Math.floor((score - 10) / 2));
      }
    }
  });
});
