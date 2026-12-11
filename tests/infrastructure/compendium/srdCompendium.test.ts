import { describe, expect, test } from 'vitest';
import { SPELLCASTING_CLASSES } from '../../../src/application/compendium/spellcastingClasses';
import { loadMonsterIndex, loadSrdLayer } from '../../../src/content/srd-5.2';
import {
  createSrdCompendium,
  monsterChunkOf,
  SRD_COUNTS,
  SRD_SOURCES,
  type SrdSources,
} from '../../../src/infrastructure/compendium/srdCompendium';

function fakeSources(overrides: Partial<Record<string, unknown>> = {}) {
  const loads: string[] = [];
  const failures = new Map<string, number>();
  const source = (name: string, data: unknown) => async () => {
    loads.push(name);
    const left = failures.get(name) ?? 0;
    if (left > 0) {
      failures.set(name, left - 1);
      throw new Error('offline');
    }
    return { default: name in overrides ? overrides[name] : data };
  };
  const indexSource = (data: unknown[]) => async () => {
    loads.push('monsterIndex');
    const left = failures.get('monsterIndex') ?? 0;
    if (left > 0) {
      failures.set('monsterIndex', left - 1);
      throw new Error('offline');
    }
    return ('monsterIndex' in overrides ? overrides.monsterIndex : data) as never;
  };
  const sources: SrdSources = {
    abilities: source('abilities', [{ id: 'str', name: 'Fuerza', abbreviation: 'Fue' }]),
    skills: source('skills', []),
    languages: source('languages', []),
    terms: source('terms', {
      damageTypes: [{ id: 'fire', name: 'Fuego', examples: '' }],
      conditions: [],
      senses: [],
      speedModes: [],
      creatureTypes: [{ id: 'beast', name: 'Bestia' }],
      creatureSizes: [{ id: 'tiny', name: 'Diminuto' }],
    }),
    spells: source('spells', {
      spells: [{ id: 's' }],
      spellSchools: [{ id: 'evocation', name: 'Evocación' }],
    }),
    monsterIndex: indexSource([
      {
        id: 'rat',
        name: 'Rata',
        challengeRating: 0,
        type: 'beast',
        sizes: ['tiny'],
        swarmSize: null,
      },
      {
        id: 'owlbear',
        name: 'Osolechuza',
        challengeRating: 3,
        type: 'beast',
        sizes: ['tiny'],
        swarmSize: null,
      },
      {
        id: 'ghost',
        name: 'Fantasma',
        challengeRating: 3,
        type: 'beast',
        sizes: ['tiny'],
        swarmSize: null,
      },
    ]),
    monsterChunks: [
      source('chunk1', [{ id: 'rat', name: 'Rata' }]),
      source('chunk2', []),
      source('chunk3', [{ id: 'owlbear', name: 'Osolechuza' }]),
      source('chunk4', []),
    ],
    magicItems: source('magicItems', { magicItems: [{ id: 'm' }] }),
    magicItemTables: source('magicItemTables', {
      magicItemCategories: [{ id: 'ring', name: 'Anillo' }],
      magicItemRarities: [{ id: 'rare', name: 'Rara' }],
    }),
    equipment: source('equipment', {
      items: [{ id: 'rope' }],
      weapons: [{ id: 'club' }],
      armors: [{ id: 'shield' }],
      itemCategories: [{ id: 'tools', name: 'Herramientas' }],
      weaponProperties: [{ id: 'light', name: 'Ligera', description: '' }],
      weaponMasteries: [{ id: 'nick', name: 'Incisión', description: '' }],
    }),
    poisons: source('poisons', {
      poisons: [{ id: 'p' }],
      poisonTypes: [{ id: 'injury', name: 'Herida' }],
    }),
    currencies: source('currencies', [{ id: 'gp' }]),
    classes: source('classes', [{ id: 'wizard' }]),
    xp: source('xp', { proficiencyBonusByLevel: [2, 2], xpByLevel: [0, 300] }),
    species: source('species', [{ id: 'elf' }]),
    backgrounds: source('backgrounds', [{ id: 'sage' }]),
    feats: source('feats', [{ id: 'alert' }]),
    rules: source('rules', { ruleEntries: [{ id: 'r' }], ruleSections: [{ id: 's' }] }),
  };
  return { sources, loads, failNext: (name: string, count = 1) => failures.set(name, count) };
}

describe('the chunk of a monster', () => {
  test.each([
    [0, 0],
    [0.125, 0],
    [0.5, 0],
    [1, 1],
    [2, 1],
    [3, 2],
    [5, 2],
    [6, 3],
    [30, 3],
  ])('rating %s goes to chunk %s', (rating, chunk) => {
    expect(monsterChunkOf(rating)).toBe(chunk);
  });
});

describe('with fake sources', () => {
  test('the counts are the given ones and need no load', () => {
    const { sources, loads } = fakeSources();
    const counts = { ...SRD_COUNTS, spells: 1 };
    expect(createSrdCompendium(sources, counts).counts()).toBe(counts);
    expect(loads).toEqual([]);
  });

  test('lookups join the small tables', async () => {
    const { sources } = fakeSources();
    const lookups = await createSrdCompendium(sources).lookups();
    expect(lookups.abilities).toEqual([{ id: 'str', name: 'Fuerza', abbreviation: 'Fue' }]);
    expect(lookups.creatureTypes).toEqual([{ id: 'beast', name: 'Bestia' }]);
    expect(Object.keys(lookups).sort()).toEqual([
      'abilities',
      'conditions',
      'creatureSizes',
      'creatureTypes',
      'damageTypes',
      'languages',
      'senses',
      'skills',
      'speedModes',
    ]);
  });

  test('spells come with the schools and the classes that cast', async () => {
    const { sources } = fakeSources();
    const book = await createSrdCompendium(sources).spells();
    expect(book.spells).toEqual([{ id: 's' }]);
    expect(book.schools).toEqual([{ id: 'evocation', name: 'Evocación' }]);
    expect(book.classes).toBe(SPELLCASTING_CLASSES);
  });

  test('the monster list needs the index and the names, not a single stat block', async () => {
    const { sources, loads } = fakeSources();
    const book = await createSrdCompendium(sources).monsters();
    expect(book.entries.map((entry) => entry.id)).toEqual(['rat', 'owlbear', 'ghost']);
    expect(book.types).toEqual([{ id: 'beast', name: 'Bestia' }]);
    expect(book.sizes).toEqual([{ id: 'tiny', name: 'Diminuto' }]);
    expect(loads.some((name) => name.startsWith('chunk'))).toBe(false);
  });

  test('a stat block loads only its own chunk', async () => {
    const { sources, loads } = fakeSources();
    const compendium = createSrdCompendium(sources);
    expect(await compendium.monster('owlbear')).toEqual({ id: 'owlbear', name: 'Osolechuza' });
    expect(loads.filter((name) => name.startsWith('chunk'))).toEqual(['chunk3']);
    expect(await compendium.monster('rat')).toEqual({ id: 'rat', name: 'Rata' });
    expect(loads.filter((name) => name.startsWith('chunk'))).toEqual(['chunk3', 'chunk1']);
  });

  test('an unknown monster is null, and a chunk that lacks it is an error', async () => {
    const { sources, loads } = fakeSources();
    const compendium = createSrdCompendium(sources);
    expect(await compendium.monster('nothing')).toBeNull();
    expect(loads.filter((name) => name.startsWith('chunk'))).toEqual([]);
    await expect(compendium.monster('ghost')).rejects.toThrow('ghost');
  });

  test('magic items are renamed', async () => {
    const { sources } = fakeSources();
    expect(await createSrdCompendium(sources).magicItems()).toEqual({
      items: [{ id: 'm' }],
      categories: [{ id: 'ring', name: 'Anillo' }],
      rarities: [{ id: 'rare', name: 'Rara' }],
    });
  });

  test('equipment joins gear, poisons, currencies and damage types', async () => {
    const { sources } = fakeSources();
    expect(await createSrdCompendium(sources).equipment()).toEqual({
      items: [{ id: 'rope' }],
      weapons: [{ id: 'club' }],
      armors: [{ id: 'shield' }],
      categories: [{ id: 'tools', name: 'Herramientas' }],
      properties: [{ id: 'light', name: 'Ligera', description: '' }],
      masteries: [{ id: 'nick', name: 'Incisión', description: '' }],
      poisons: [{ id: 'p' }],
      poisonTypes: [{ id: 'injury', name: 'Herida' }],
      currencies: [{ id: 'gp' }],
      damageTypes: [{ id: 'fire', name: 'Fuego', examples: '' }],
    });
  });

  test('classes bring the proficiency bonus', async () => {
    const { sources } = fakeSources();
    expect(await createSrdCompendium(sources).classes()).toEqual({
      classes: [{ id: 'wizard' }],
      proficiencyBonusByLevel: [2, 2],
    });
  });

  test('the plain collections and the rules', async () => {
    const { sources } = fakeSources();
    const compendium = createSrdCompendium(sources);
    expect(await compendium.species()).toEqual([{ id: 'elf' }]);
    expect(await compendium.backgrounds()).toEqual([{ id: 'sage' }]);
    expect(await compendium.feats()).toEqual([{ id: 'alert' }]);
    expect(await compendium.rules()).toEqual({ entries: [{ id: 'r' }], sections: [{ id: 's' }] });
  });

  test('a chunk loads once however many pages ask for it', async () => {
    const { sources, loads } = fakeSources();
    const compendium = createSrdCompendium(sources);
    await Promise.all([compendium.spells(), compendium.spells()]);
    await compendium.spells();
    expect(loads.filter((name) => name === 'spells')).toHaveLength(1);
    expect(await compendium.spells()).toBe(await compendium.spells());
  });

  test('a failed load can be tried again', async () => {
    const { sources, loads, failNext } = fakeSources();
    failNext('feats');
    const compendium = createSrdCompendium(sources);
    await expect(compendium.feats()).rejects.toThrow('offline');
    expect(await compendium.feats()).toEqual([{ id: 'alert' }]);
    expect(loads.filter((name) => name === 'feats')).toHaveLength(2);
  });

  test('a failure in a part of the lookups fails the whole load and is retried', async () => {
    const { sources, failNext } = fakeSources();
    failNext('terms');
    const compendium = createSrdCompendium(sources);
    await expect(compendium.monsters()).rejects.toThrow('offline');
    expect((await compendium.monsters()).entries).toHaveLength(3);
  });
});

describe('with the real content', () => {
  test('the counts of the hub are the size of the data', async () => {
    const layer = await loadSrdLayer();
    const compendium = createSrdCompendium();
    const counts = compendium.counts();
    const equipment = await compendium.equipment();
    expect(counts).toEqual({
      spells: layer.spells?.length,
      monsters: (await loadMonsterIndex()).length,
      'magic-items': layer.magicItems?.length,
      equipment:
        equipment.items.length +
        equipment.weapons.length +
        equipment.armors.length +
        equipment.poisons.length,
      classes: layer.classes?.length,
      species: layer.species?.length,
      backgrounds: layer.backgrounds?.length,
      feats: layer.feats?.length,
      rules: (layer.ruleEntries?.length ?? 0) + (layer.ruleSections?.length ?? 0),
    });
  });

  test('the spellcasting classes are those of the spells, with the official names', async () => {
    const compendium = createSrdCompendium();
    const { spells } = await compendium.spells();
    const used = [...new Set(spells.flatMap((spell) => spell.classes))].sort();
    expect(SPELLCASTING_CLASSES.map((c) => c.id).sort()).toEqual(used);
    const { classes } = await compendium.classes();
    for (const { id, name } of SPELLCASTING_CLASSES)
      expect(classes.find((candidate) => candidate.id === id)?.name.masculine).toBe(name);
  });

  test('no spell says its concentration twice', async () => {
    const { spells } = await createSrdCompendium().spells();
    for (const spell of spells) {
      expect(spell.duration.toLowerCase()).not.toContain('concentración, concentración');
      if (spell.concentration) expect(spell.duration).toMatch(/^Concentración, hasta /);
    }
  });

  test('every class says whether it needs all its primary abilities or any', async () => {
    const { classes } = await createSrdCompendium().classes();
    const modes = classes.map((c) => [c.id, c.primaryAbilityMode]);
    expect(modes.filter(([, mode]) => mode === 'any')).toEqual([['fighter', 'any']]);
  });

  test('every monster of the index is in the chunk its rating points to', async () => {
    const compendium = createSrdCompendium();
    const { entries } = await compendium.monsters();
    expect(entries).toHaveLength(330);
    for (const chunk of [0, 1, 2, 3]) {
      const stats = (await SRD_SOURCES.monsterChunks[chunk]?.())?.default as {
        id: string;
        challenge: { rating: number };
      }[];
      for (const monster of stats) expect(monsterChunkOf(monster.challenge.rating)).toBe(chunk);
    }
    for (const entry of entries) expect((await compendium.monster(entry.id))?.id).toBe(entry.id);
  });

  test('every id of a kind is unique, which the routes rely on', async () => {
    const compendium = createSrdCompendium();
    const equipment = await compendium.equipment();
    const ids = [
      ...equipment.items,
      ...equipment.weapons,
      ...equipment.armors,
      ...equipment.poisons,
    ].map((x) => x.id);
    expect(new Set(ids).size).toBe(ids.length);
    const rules = await compendium.rules();
    const entryIds = rules.entries.map((e) => e.id);
    expect(new Set(entryIds).size).toBe(entryIds.length);
    const sectionIds = rules.sections.map((s) => s.id);
    expect(new Set(sectionIds).size).toBe(sectionIds.length);
  });

  test('the lookups name everything a stat block refers to', async () => {
    const compendium = createSrdCompendium();
    const lookups = await compendium.lookups();
    const { entries } = await compendium.monsters();
    const known = (table: readonly { id: string }[], id: string) =>
      table.some((entry) => entry.id === id);
    for (const entry of entries) {
      const monster = await compendium.monster(entry.id);
      if (!monster) throw new Error(entry.id);
      expect(known(lookups.creatureTypes, monster.type)).toBe(true);
      for (const size of monster.sizes) expect(known(lookups.creatureSizes, size)).toBe(true);
      for (const speed of monster.speeds)
        expect(known(lookups.speedModes, speed.modeId)).toBe(true);
      for (const sense of monster.senses) expect(known(lookups.senses, sense.senseId)).toBe(true);
      for (const skill of monster.skills) expect(known(lookups.skills, skill.skillId)).toBe(true);
      for (const immunity of monster.conditionImmunities)
        expect(known(lookups.conditions, immunity.conditionId)).toBe(true);
      for (const modifier of [
        ...monster.damageResistances,
        ...monster.damageVulnerabilities,
        ...monster.damageImmunities,
      ])
        if ('damageTypeId' in modifier)
          expect(known(lookups.damageTypes, modifier.damageTypeId)).toBe(true);
    }
  });

  test('the ids that pages link to exist', async () => {
    const compendium = createSrdCompendium();
    const [spells, equipment, magic, rules, species, classes, backgrounds, feats] =
      await Promise.all([
        compendium.spells(),
        compendium.equipment(),
        compendium.magicItems(),
        compendium.rules(),
        compendium.species(),
        compendium.classes(),
        compendium.backgrounds(),
        compendium.feats(),
      ]);
    const spellIds = new Set(spells.spells.map((spell) => spell.id));
    const gearIds = new Set(
      [...equipment.items, ...equipment.weapons, ...equipment.armors].map((item) => item.id),
    );
    const missing: string[] = [];
    const need = (set: Set<string>, id: string, where: string) => {
      if (!set.has(id)) missing.push(`${where}: ${id}`);
    };
    for (const item of magic.items)
      for (const id of item.base?.itemIds ?? []) need(gearIds, id, `magic ${item.id}`);
    const entryIds = new Set(rules.entries.map((entry) => entry.id));
    for (const entry of rules.entries)
      for (const id of entry.seeAlso) need(entryIds, id, `rule ${entry.id}`);
    for (const one of species) {
      for (const spell of one.spells) need(spellIds, spell.spellId, `species ${one.id}`);
      for (const choice of one.choices)
        if (choice.kind === 'lineage')
          for (const option of choice.options)
            for (const spell of option.spells)
              need(spellIds, spell.spellId, `lineage ${option.id}`);
    }
    for (const characterClass of classes.classes)
      for (const subclass of characterClass.subclasses)
        for (const group of subclass.alwaysPreparedSpells)
          for (const id of group.spellIds) need(spellIds, id, `subclass ${subclass.id}`);
    const featIds = new Set(feats.map((feat) => feat.id));
    for (const background of backgrounds) {
      need(featIds, background.originFeat, `background ${background.id}`);
      if ('itemId' in background.toolProficiency)
        need(gearIds, background.toolProficiency.itemId, `tool ${background.id}`);
    }
    const propertyIds = new Set(equipment.properties.map((term) => term.id));
    const masteryIds = new Set(equipment.masteries.map((term) => term.id));
    for (const weapon of equipment.weapons) {
      for (const id of weapon.properties) need(propertyIds, id, `weapon ${weapon.id}`);
      if (weapon.mastery !== null) need(masteryIds, weapon.mastery, `mastery ${weapon.id}`);
      if (weapon.ammunition !== null) need(gearIds, weapon.ammunition, `ammunition ${weapon.id}`);
    }
    expect(missing).toEqual([]);
  });
});
