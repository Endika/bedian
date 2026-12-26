import { describe, expect, it } from 'vitest';
import featureHeadings from './srd-5.2/featureHeadings.json';
import { realFixes } from './srd-5.2/mapping/realFixes';
import { byId, profile, withTheSrdLayer } from './srdLayerHarness';

withTheSrdLayer();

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
