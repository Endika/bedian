import { describe, expect, test } from 'vitest';
import { buildSheet } from '../../../../src/application/character/sheet/sheetModel';
import { standardMechanics } from '../../../../src/domain/mechanics/MechanicsRegistry';
import {
  abilityScores,
  classLevels,
  makeCharacter,
} from '../../../domain/character/characterFixtures';
import {
  clericCharacter,
  clericInitiate,
  rogueCharacter,
} from '../../../domain/character/creationFixtures';
import { homebrew } from '../../../domain/character/homebrewFixtures';
import { fighterAt, wizardAt } from '../../../domain/character/levelUpFixtures';
import { spellsOf } from '../../../domain/character/spells';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

describe('the sheet of a fighter', () => {
  const sheetOf = () => buildSheet(fighterAt(1, 0, { coins: { gp: 15 } }), profile);

  test('header', () => {
    const sheet = sheetOf();
    expect(sheet.name).toBe('Aldara');
    expect(sheet.identity).toStrictEqual({ level: 1, line: 'Guerrera · Humana · Soldado' });
    expect(sheet.experience).toStrictEqual({ current: 0, next: 300 });
    expect(sheet.progress).toStrictEqual({ kind: 'needs-experience', missing: 300 });
    expect(sheet.blocks).toStrictEqual([
      'abilities',
      'combat',
      'saves',
      'skills',
      'features',
      'proficiencies',
      'equipment',
      'personality',
    ]);
  });

  test('abilities and saving throws', () => {
    const sheet = sheetOf();
    expect(sheet.abilities).toStrictEqual([
      { id: 'str', name: 'Fuerza', abbreviation: 'Fue', score: 17, modifier: '+3' },
      { id: 'dex', name: 'Destreza', abbreviation: 'Des', score: 14, modifier: '+2' },
      { id: 'con', name: 'Constitución', abbreviation: 'Con', score: 14, modifier: '+2' },
      { id: 'int', name: 'Inteligencia', abbreviation: 'Int', score: 8, modifier: '−1' },
      { id: 'wis', name: 'Sabiduría', abbreviation: 'Sab', score: 10, modifier: '+0' },
      { id: 'cha', name: 'Carisma', abbreviation: 'Car', score: 12, modifier: '+1' },
    ]);
    expect(
      sheet.savingThrows.map(({ id, bonus, proficient }) => [id, bonus, proficient]),
    ).toStrictEqual([
      ['str', '+5', true],
      ['dex', '+2', false],
      ['con', '+4', true],
      ['int', '−1', false],
      ['wis', '+0', false],
      ['cha', '+1', false],
    ]);
  });

  test('equipment and coins', () => {
    const sheet = sheetOf();
    expect(sheet.equipment[0]).toStrictEqual({
      itemId: 'chain-mail',
      name: 'Cota de malla',
      quantity: 1,
      equipped: false,
      wearable: true,
      openable: false,
    });
    expect(sheet.equipment.find(({ itemId }) => itemId === 'dungeoneer-pack')).toStrictEqual({
      itemId: 'dungeoneer-pack',
      name: 'Paquete de explorador de mazmorras',
      quantity: 1,
      equipped: false,
      wearable: false,
      openable: true,
    });
    expect(sheet.equipment.find(({ itemId }) => itemId === 'javelin')).toStrictEqual({
      itemId: 'javelin',
      name: 'Jabalina',
      quantity: 8,
      equipped: false,
      wearable: true,
      openable: false,
    });
    expect(sheet.equipment.map(({ itemId, wearable }) => [itemId, wearable])).toStrictEqual([
      ['chain-mail', true],
      ['greatsword', true],
      ['flail', true],
      ['javelin', true],
      ['dungeoneer-pack', false],
      ['spear', true],
      ['shortbow', true],
      ['arrows', false],
      ['dice', false],
      ['healers-kit', false],
      ['quiver', false],
      ['clothes-travelers', false],
    ]);
    expect(
      sheet.coins.map(({ currencyId, name, abbreviation, amount }) => [
        currencyId,
        name,
        abbreviation,
        amount,
      ]),
    ).toStrictEqual([
      ['pp', 'Pieza de platino', 'ppt', 0],
      ['gp', 'Pieza de oro', 'po', 15],
      ['ep', 'Pieza de electro', 'pe', 0],
      ['sp', 'Pieza de plata', 'pp', 0],
      ['cp', 'Pieza de cobre', 'pc', 0],
    ]);
  });

  test('personality is listed field by field, empty until written', () => {
    const sheet = sheetOf();
    expect(sheet.personality.map(({ field, text }) => [field, text])).toStrictEqual([
      ['traits', ''],
      ['ideals', ''],
      ['bonds', ''],
      ['flaws', ''],
      ['relationships', ''],
    ]);
    const written = buildSheet(
      fighterAt(1, 0, {
        personality: { traits: 'A', ideals: 'B', bonds: 'C', flaws: 'D', relationships: 'E' },
      }),
      profile,
    );
    expect(written.personality.map(({ text }) => text)).toStrictEqual(['A', 'B', 'C', 'D', 'E']);
    expect(written.personality[0]?.label).toBe('Rasgos de personalidad');
  });
});

describe('progress', () => {
  test('ready with the experience, and at the last level', () => {
    expect(buildSheet(fighterAt(1, 300), profile).progress).toStrictEqual({ kind: 'ready' });
    expect(buildSheet(fighterAt(1, 299), profile).progress).toStrictEqual({
      kind: 'needs-experience',
      missing: 1,
    });
    const top = makeCharacter({ classes: [classLevels('fighter', 20)] });
    const sheet = buildSheet(top, profile);
    expect(sheet.progress).toStrictEqual({ kind: 'max-level' });
    expect(sheet.experience.next).toBeNull();
  });
});

describe('the sheet of a wizard', () => {
  const sheetOf = () => buildSheet(wizardAt(1, 0), profile);

  test('spells', () => {
    const sheet = sheetOf();
    expect(sheet.blocks).toContain('spells');
    expect(sheet.spellcasting.slots).toStrictEqual([{ key: '1', level: 1, total: 2, left: 2 }]);
    expect(sheet.spellcasting.blocked).toBe(false);
    const [own, feat] = sheet.spellcasting.groups;
    expect(own?.id).toBe('class-wizard');
    expect(own?.title).toBe('Maga');
    expect([own?.ability, own?.saveDc, own?.attackBonus]).toStrictEqual(['Inteligencia', 13, '+5']);
    expect(own?.cantrips.map(({ name }) => name)).toStrictEqual([
      'Descarga de fuego',
      'Luz',
      'Mano de mago',
    ]);
    expect(own?.prepared.map(({ id }) => id)).toStrictEqual([
      'magic-missile',
      'shield',
      'sleep',
      'detect-magic',
    ]);
    expect(own?.spellbook).toHaveLength(6);
    expect(own?.granted).toStrictEqual([]);
    expect(own?.cantrips[0]).toStrictEqual({
      id: 'fire-bolt',
      name: 'Descarga de fuego',
      subtitle: 'Truco de evocación',
      castingTime: 'Acción',
      range: '36 m',
      description: own?.cantrips[0]?.description,
    });
    expect(own?.prepared[3]?.castingTime).toBe('Acción o ritual');
    expect(feat?.title).toBe('Iniciado en la magia');
    expect(feat?.cantrips.map(({ id }) => id)).toStrictEqual(['acid-splash', 'prestidigitation']);
    expect(feat?.prepared.map(({ id }) => id)).toStrictEqual(['shield']);
    expect([feat?.ability, feat?.saveDc, feat?.attackBonus]).toStrictEqual([
      'Inteligencia',
      13,
      '+5',
    ]);
  });
});

describe('other characters', () => {
  test('a cleric with a protector order gets weapon and armor training, and a subclass-less group', () => {
    const sheet = buildSheet(clericCharacter(), profile);
    expect(sheet.proficiencies.find(({ label }) => label === 'Armas')?.values).toStrictEqual([
      'Armas sencillas',
      'Armas marciales',
    ]);
    expect(
      sheet.features.find(({ id }) => id === 'class-cleric')?.features.map(({ name }) => name),
    ).toContain('Protector');
  });

  test('a rogue knows thieves cant besides its languages', () => {
    const sheet = buildSheet(rogueCharacter(), profile);
    expect(sheet.proficiencies.find(({ label }) => label === 'Idiomas')?.values).toContain(
      'Jerga de ladrones',
    );
    expect(sheet.skills.find(({ id }) => id === 'stealth')?.proficiency).toBe('expertise');
  });

  test('a barbarian without armor uses its defense, and joining another class adds its training', () => {
    const sheet = buildSheet(
      makeCharacter({
        classes: [classLevels('barbarian', 1), classLevels('wizard', 1)],
      }),
      profile,
    );
    expect(sheet.combat.armorSource).toBe('Sin armadura');
    expect(sheet.combat.hitDice).toBe('1d12 + 1d6');
    expect(sheet.identity.line).toContain('Bárbara y Maga');
  });

  test('a champion has its subclass features in a group of its own', () => {
    const sheet = buildSheet(
      makeCharacter({ classes: [classLevels('fighter', 3, { subclassId: 'champion' })] }),
      profile,
    );
    expect(sheet.features.map(({ id }) => id)).toContain('subclass-champion');
  });

  test('the spells a domain gives are not listed again among the prepared ones', () => {
    const sheet = buildSheet(
      makeCharacter({
        classes: [classLevels('cleric', 3, { subclassId: 'life-domain' })],
        spells: spellsOf({
          cleric: { cantripIds: ['guidance'], preparedIds: ['bless', 'guiding-bolt', 'aid'] },
        }),
      }),
      profile,
    );
    const group = sheet.spellcasting.groups.find(({ id }) => id === 'class-cleric');
    expect(group?.prepared.map(({ id }) => id)).toStrictEqual(['guiding-bolt']);
    expect(group?.granted.map(({ id }) => id)).toStrictEqual([
      'aid',
      'bless',
      'cure-wounds',
      'lesser-restoration',
    ]);
  });

  test('two Magic Initiate feats are two groups, each with its own list, ability and figures', () => {
    const sheet = buildSheet(
      makeCharacter({
        backgroundId: 'acolyte',
        speciesChoices: { versatile: 'magic-initiate' },
        baseAbilityScores: abilityScores(10, 10, 10, 12, 14, 10),
        originFeats: {
          background: clericInitiate,
          species: {
            kind: 'spells',
            listClassId: 'wizard',
            abilityId: 'int',
            cantripIds: ['light', 'mage-hand'],
            spellIds: ['shield'],
          },
        },
      }),
      profile,
    );
    const [first, second, ...rest] = sheet.spellcasting.groups;
    expect(rest).toStrictEqual([]);
    expect([first?.id, first?.ability, first?.saveDc, first?.attackBonus]).toStrictEqual([
      'feat-magic-initiate-0',
      'Sabiduría',
      12,
      '+4',
    ]);
    expect(first?.cantrips.map(({ id }) => id)).toStrictEqual(['spare-the-dying', 'thaumaturgy']);
    expect(first?.prepared.map(({ id }) => id)).toStrictEqual(['cure-wounds']);
    expect([second?.id, second?.ability, second?.saveDc, second?.attackBonus]).toStrictEqual([
      'feat-magic-initiate-1',
      'Inteligencia',
      11,
      '+3',
    ]);
    expect(second?.cantrips.map(({ id }) => id)).toStrictEqual(['light', 'mage-hand']);
    expect(second?.prepared.map(({ id }) => id)).toStrictEqual(['shield']);
  });

  test('a druid of the land has the spells of the land it chose, and only those', () => {
    const druid = (terrain: string) =>
      buildSheet(
        makeCharacter({
          classes: [classLevels('druid', 3, { subclassId: 'circle-of-the-land' })],
          classFeatureChoices: { 'land-circle-of-the-land-spells': { terrain: [terrain] } },
        }),
        profile,
      )
        .spellcasting.groups.find(({ id }) => id === 'class-druid')
        ?.granted.map(({ id }) => id);
    expect(druid('arid')).toStrictEqual(['blur', 'fire-bolt', 'burning-hands']);
    expect(druid('polar')).toStrictEqual(['hold-person', 'fog-cloud', 'ray-of-frost']);
  });

  test('a warlock has pact magic slots', () => {
    const sheet = buildSheet(
      makeCharacter({ classes: [classLevels('warlock', 1)], spells: spellsOf({}) }),
      profile,
    );
    expect(sheet.spellcasting.slots).toStrictEqual([{ key: 'pact', level: 1, total: 1, left: 1 }]);
  });

  test('what a class casts free, recovers and spends of its magic is counted apart', () => {
    const character = makeCharacter({
      classes: [classLevels('sorcerer', 5), classLevels('ranger', 1), classLevels('warlock', 2)],
      classFeatureChoices: {
        'warlock-eldritch-invocations': { invocations: ['armor-of-shadows'] },
      },
    });
    const { spentSlots: _, ...unspent } = character;
    const whole = buildSheet(unspent, profile).spellcasting;
    expect(whole.counters).toStrictEqual([
      { key: 'sorcery-points', title: 'Puntos de hechicería', total: 5, left: 5 },
      { key: 'free-hunters-mark', title: 'Marca del cazador sin espacio', total: 2, left: 2 },
      { key: 'sorcerer-sorcerous-restoration', title: expect.any(String), total: 1, left: 1 },
      { key: 'warlock-magical-cunning', title: 'Astucia mágica', total: 1, left: 1 },
    ]);
    expect(whole.atWill).toStrictEqual(['Armadura de mago']);
    const spentSlots = { 'sorcery-points': 2, 'free-hunters-mark': 9 };
    const spent = buildSheet({ ...character, spentSlots }, profile).spellcasting;
    expect(spent.counters.map(({ left }) => left)).toStrictEqual([3, 0, 1, 1]);
  });

  test('a sheet with no such magic counts none', () => {
    const { counters, atWill } = buildSheet(clericCharacter(), profile).spellcasting;
    expect([counters, atWill]).toStrictEqual([[], []]);
  });

  test('a tiefling who has not chosen an ability still lists its spells, without the figures', () => {
    const sheet = buildSheet(
      makeCharacter({
        speciesId: 'tiefling',
        speciesChoices: { 'fiendish-legacy': 'fiendish-legacy-abyssal' },
      }),
      profile,
    );
    const group = sheet.spellcasting.groups.find(({ id }) => id === 'species');
    expect([group?.ability, group?.saveDc, group?.attackBonus]).toStrictEqual([null, null, null]);
    expect(group?.cantrips.map(({ id }) => id)).toContain('poison-spray');
  });
});

describe('the homebrew items of a sheet', () => {
  const strong = homebrew({ id: 'strong', effects: [{ kind: 'armor-class', bonus: 5 }] });
  const character = fighterAt(1, 0, { homebrew: [homebrew(), strong] });
  const at = (humanGm: boolean) =>
    buildSheet(character, profile, standardMechanics, {
      campaignId: 'c1',
      humanGm,
      rulings: [],
    });

  test('all count while it is read away from a table', () => {
    const sheet = buildSheet(character, profile);
    expect(sheet.homebrew.map(({ standing }) => standing)).toStrictEqual([null, null]);
  });

  test('stand as the table where it is read has them, and give nothing when they do not count', () => {
    expect(at(true).homebrew.map(({ standing }) => standing)).toStrictEqual([
      null,
      'Falta el visto bueno del máster: por ahora, en esta mesa cuenta como un objeto normal.',
    ]);
    expect(at(false).homebrew.map(({ standing }) => standing)).toStrictEqual([
      null,
      'En esta mesa cuenta como un objeto normal.',
    ]);
    const { armorClass } = buildSheet(character, profile).combat;
    expect(Number(armorClass) - Number(at(false).combat.armorClass)).toBe(5);
  });
});
