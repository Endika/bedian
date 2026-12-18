import { describe, expect, test } from 'vitest';
import {
  type CharacterRecord,
  fromRecord,
  isCharacterId,
  migrateCharacterData,
  sameJson,
  summarize,
  toColumns,
  toValidColumns,
} from '../../../src/application/character/characterDto';
import type { Character } from '../../../src/domain/character/Character';
import { wizardCharacter } from '../../domain/character/creationFixtures';

const ID = '11111111-1111-4111-8111-111111111111';

/** A character that uses every optional and variant part of the shape. */
const rich: Character = wizardCharacter({
  id: ID,
  alignmentId: 'neutral-good',
  speciesSpellcastingAbility: 'wis',
  classes: [
    { classId: 'wizard', subclassId: 'evoker', level: 3, hitPointRolls: [4, 2] },
    { classId: 'fighter', subclassId: null, level: 1, hitPointRolls: [] },
  ],
  feats: [
    {
      featId: 'magic-initiate',
      source: { kind: 'class', classId: 'wizard', level: 4 },
      choices: { kind: 'proficiencies', skillIds: ['arcana'], toolIds: ['dice'] },
      abilityIncreases: { int: 1 },
    },
  ],
  originFeats: {
    background: {
      kind: 'spells',
      listClassId: 'wizard',
      abilityId: 'int',
      cantripIds: ['light'],
      spellIds: ['shield'],
    },
    species: { kind: 'proficiencies', skillIds: [], toolIds: [] },
  },
  coins: { gp: 5 },
  classFeatureChoices: { feature: { choice: ['a', 'b'] } },
  weaponMasteryIds: { fighter: ['greatsword'] },
  personality: {
    traits: 'Curiosa y terca',
    ideals: 'El saber',
    bonds: 'Su maestra',
    flaws: 'No sabe perder',
    relationships: 'Rival de Bran',
  },
  creation: {
    abilityScoreMethod: {
      kind: 'rolled',
      dice: [
        [6, 5, 4, 1],
        [3, 3, 3, 2],
      ],
    },
    startingEquipment: { classPackageId: 'a', backgroundPackageId: 'b' },
    purchases: [{ itemId: 'dagger', quantity: 2 }],
  },
});

const record = (data: unknown, schemaVersion = 1): CharacterRecord => ({
  id: ID,
  profileId: 'srd-5.2',
  schemaVersion,
  data,
  updatedAt: '2026-12-12T10:00:00+00:00',
});

const dataOf = (character: Character): Record<string, unknown> =>
  JSON.parse(JSON.stringify(toColumns(character).data));

describe('toColumns', () => {
  test('splits the id and the schema version from the data', () => {
    const columns = toColumns(rich);
    expect(columns.id).toBe(ID);
    expect(columns.schemaVersion).toBe(1);
    expect(columns.data).not.toHaveProperty('id');
    expect(columns.data).not.toHaveProperty('schemaVersion');
    expect(columns.data).toHaveProperty('name', rich.name);
  });
});

describe('fromRecord', () => {
  test('gives back the character that went in, through JSON', () => {
    expect(fromRecord(record(dataOf(rich)))).toStrictEqual({
      character: rich,
      profileId: 'srd-5.2',
      updatedAt: '2026-12-12T10:00:00+00:00',
    });
  });

  test('keeps the characters with no optional parts as they are', () => {
    const plain = wizardCharacter({ id: ID });
    expect(fromRecord(record(dataOf(plain)))?.character).toStrictEqual(plain);
  });

  test('reads every grammatical gender and every ability', () => {
    for (const grammaticalGender of ['feminine', 'masculine', 'neutral'] as const) {
      const character = wizardCharacter({ id: ID, grammaticalGender });
      expect(fromRecord(record(dataOf(character)))?.character).toStrictEqual(character);
    }
    for (const speciesSpellcastingAbility of ['str', 'dex', 'con', 'int', 'wis', 'cha'] as const) {
      const character = wizardCharacter({ id: ID, speciesSpellcastingAbility });
      expect(fromRecord(record(dataOf(character)))?.character).toStrictEqual(character);
    }
  });

  test('reads every kind of creation', () => {
    for (const abilityScoreMethod of [{ kind: 'standard-array' }, { kind: 'point-buy' }] as const) {
      const character = wizardCharacter({
        id: ID,
        creation: { ...rich.creation, abilityScoreMethod },
      });
      expect(fromRecord(record(dataOf(character)))?.character).toStrictEqual(character);
    }
  });

  test('rejects a newer or an unknown schema version', () => {
    for (const version of [0, 2, -1, 1.5, Number.NaN]) {
      expect(fromRecord(record(dataOf(rich), version))).toBeNull();
    }
  });

  const set = (path: string[], value: unknown) => {
    const data = dataOf(rich);
    let target = data as Record<string, unknown>;
    for (const key of path.slice(0, -1)) target = target[key] as Record<string, unknown>;
    const last = path[path.length - 1] as string;
    if (value === undefined) delete target[last];
    else target[last] = value;
    return data;
  };

  test.each([
    ['name of another type', ['name'], 5],
    ['a missing name', ['name'], undefined],
    ['an unknown gender', ['grammaticalGender'], 'other'],
    ['a species choice that is not text', ['speciesChoices', 'x'], 1],
    ['an unknown spellcasting ability', ['speciesSpellcastingAbility'], 'luck'],
    ['an alignment that is not text', ['alignmentId'], 3],
    ['classes that are not a list', ['classes'], {}],
    ['a class level that is not whole', ['classes', '0', 'level'], 1.5],
    ['a subclass that is not text', ['classes', '0', 'subclassId'], 7],
    ['hit point rolls that are not numbers', ['classes', '0', 'hitPointRolls'], ['a']],
    ['an ability score that is not a number', ['baseAbilityScores', 'str'], '10'],
    ['a missing ability score', ['baseAbilityScores', 'cha'], undefined],
    ['an unknown ability in the increases', ['backgroundAbilityIncreases', 'luck'], 1],
    ['an increase that is not a number', ['backgroundAbilityIncreases', 'int'], 'x'],
    ['feature choices of the wrong depth', ['classFeatureChoices', 'feature', 'choice'], 'a'],
    ['masteries of the wrong type', ['weaponMasteryIds', 'fighter'], 'greatsword'],
    ['a feat from a source of another kind', ['feats', '0', 'source', 'kind'], 'species'],
    ['feat choices of an unknown kind', ['feats', '0', 'choices', 'kind'], 'dice'],
    ['feat choices with a missing field', ['feats', '0', 'choices', 'toolIds'], undefined],
    ['spell choices with an unknown ability', ['originFeats', 'background', 'abilityId'], 'luck'],
    ['an origin feat of the wrong type', ['originFeats', 'species'], 'x'],
    ['proficiencies that are not a list', ['proficiencies', 'skillIds'], 'a'],
    ['a background tool that is not text', ['proficiencies', 'backgroundToolId'], 1],
    ['equipment that is not equipped or not', ['equipment', '0', 'equipped'], 'yes'],
    ['coins that are not numbers', ['coins', 'gp'], '5'],
    ['spells by class of the wrong type', ['spells', 'byClass', 'wizard', 'cantripIds'], 'x'],
    ['spells by class that are not an object', ['spells', 'byClass'], []],
    ['bonus cantrips of the wrong type', ['spells', 'bonusCantripIds'], 'x'],
    ['hit points that are not a number', ['hitPoints', 'current'], 'full'],
    ['xp that is not whole', ['xp'], 0.5],
    ['a personality that is not complete', ['personality', 'flaws'], undefined],
    ['a personality that is not text', ['personality', 'traits'], 1],
    ['an unknown way of making the scores', ['creation', 'abilityScoreMethod', 'kind'], 'dice'],
    ['dice that are not numbers', ['creation', 'abilityScoreMethod', 'dice'], [['a']]],
    ['dice that are not nested', ['creation', 'abilityScoreMethod', 'dice'], [1]],
    ['a missing starting package', ['creation', 'startingEquipment', 'classPackageId'], undefined],
    ['a purchase without quantity', ['creation', 'purchases', '0', 'quantity'], undefined],
    ['an extra field', ['extra'], 1],
    ['an extra field in a nested object', ['hitPoints', 'extra'], 1],
  ] as const)('rejects %s', (_name, path, value) => {
    expect(fromRecord(record(set([...path], value)))).toBeNull();
  });

  test('rejects data that is not an object', () => {
    for (const data of [null, [], 'x', 1, undefined]) expect(fromRecord(record(data))).toBeNull();
  });

  test('keeps the id and the version of the record, not any in the data', () => {
    const forged = { ...dataOf(rich), id: 'other', schemaVersion: 9 };
    expect(fromRecord(record(forged))).toBeNull();
  });

  test('does not hide a bug behind a rejection', () => {
    const data = dataOf(rich);
    Object.defineProperty(data, 'name', {
      enumerable: true,
      get() {
        throw new RangeError('bug');
      },
    });
    expect(() => fromRecord(record(data))).toThrow(RangeError);
  });
});

describe('migrateCharacterData', () => {
  test('reads the data of version 1 as the current shape', () => {
    expect(migrateCharacterData(dataOf(rich), 1)).toStrictEqual(toColumns(rich).data);
  });

  test('reads the data saved before the notes existed, with no notes', () => {
    const { notes: _dropped, ...older } = dataOf(rich) as Record<string, unknown>;
    expect(older).not.toHaveProperty('notes');
    expect(migrateCharacterData(older, 1)).toStrictEqual(dataOf(rich));
  });

  test('keeps the notes the data has', () => {
    const noted = { ...rich, notes: 'Ojo con el posadero.' };
    expect(migrateCharacterData(dataOf(noted), 1)).toStrictEqual(toColumns(noted).data);
    expect(migrateCharacterData({ ...dataOf(rich), notes: 7 }, 1)).toBeNull();
  });

  test('has nothing to read older or newer versions with', () => {
    expect(migrateCharacterData(dataOf(rich), 0)).toBeNull();
    expect(migrateCharacterData(dataOf(rich), 2)).toBeNull();
  });

  test('rejects data that does not fit its version', () => {
    expect(migrateCharacterData({}, 1)).toBeNull();
  });
});

describe('toValidColumns', () => {
  test('gives the columns of a character, with the data as JSON carries it', () => {
    expect(toValidColumns(rich)).toStrictEqual({ ...toColumns(rich), data: dataOf(rich) });
  });

  test('refuses what is not strictly a character', () => {
    expect(toValidColumns({ ...rich, extra: 1 } as never)).toBeNull();
    expect(toValidColumns({ ...rich, xp: Number.NaN })).toBeNull();
    expect(toValidColumns({ ...rich, xp: Number.POSITIVE_INFINITY })).toBeNull();
    expect(toValidColumns({ ...rich, name: undefined } as never)).toBeNull();
  });

  test('refuses a schema version it cannot read', () => {
    expect(toValidColumns({ ...rich, schemaVersion: 2 } as never)).toBeNull();
  });
});

describe('isCharacterId', () => {
  test('accepts uuids in either case', () => {
    expect(isCharacterId(ID)).toBe(true);
    expect(isCharacterId(ID.toUpperCase())).toBe(true);
  });

  test('refuses everything else', () => {
    for (const id of [
      '',
      'x',
      `${ID} `,
      ` ${ID}`,
      `${ID}0`,
      ID.replace(/-/g, ''),
      ID.replace('1111', 'zzzz'),
      `x${ID}`,
      `${ID}\n`,
    ]) {
      expect(isCharacterId(id)).toBe(false);
    }
  });
});

describe('sameJson', () => {
  test('ignores the order of keys, at any depth', () => {
    expect(
      sameJson({ a: 1, b: { c: [1, { d: 2, e: 3 }] } }, { b: { c: [1, { e: 3, d: 2 }] }, a: 1 }),
    ).toBe(true);
  });

  test('tells apart values, lengths, keys and kinds', () => {
    expect(sameJson({ a: 1 }, { a: 2 })).toBe(false);
    expect(sameJson({ a: 1 }, { a: 1, b: 1 })).toBe(false);
    expect(sameJson({ a: 1, b: 1 }, { a: 1 })).toBe(false);
    expect(sameJson({ a: 1 }, { b: 1 })).toBe(false);
    expect(sameJson({ a: undefined }, { b: undefined })).toBe(false);
    expect(sameJson([1, 2], [1, 3])).toBe(false);
    expect(sameJson([1, 2], [1])).toBe(false);
    expect(sameJson([1], [1, 2])).toBe(false);
    expect(sameJson([], {})).toBe(false);
    expect(sameJson({}, [])).toBe(false);
    expect(sameJson({}, null)).toBe(false);
    expect(sameJson({}, 1)).toBe(false);
    expect(sameJson(null, {})).toBe(false);
    expect(sameJson(null, null)).toBe(true);
    expect(sameJson('a', 'a')).toBe(true);
    expect(sameJson(1, '1')).toBe(false);
  });
});

describe('summarize', () => {
  test('keeps what the list shows and nothing else', () => {
    const stored = fromRecord(record(dataOf(rich)));
    expect(summarize(stored as never, null)).toStrictEqual({
      id: ID,
      name: rich.name,
      profileId: 'srd-5.2',
      classes: [
        { classId: 'wizard', level: 3 },
        { classId: 'fighter', level: 1 },
      ],
      speciesId: rich.speciesId,
      backgroundId: rich.backgroundId,
      grammaticalGender: rich.grammaticalGender,
      updatedAt: '2026-12-12T10:00:00+00:00',
      portraitAssetId: null,
    });
  });

  test('carries the portrait file it is given', () => {
    const stored = fromRecord(record(dataOf(rich)));
    expect(summarize(stored as never, 'asset-1').portraitAssetId).toBe('asset-1');
  });
});
