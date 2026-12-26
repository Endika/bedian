import { describe, expect, it } from 'vitest';
import { loadMonsterIndex } from '../../src/content/srd-5.2';
import { byId, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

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
