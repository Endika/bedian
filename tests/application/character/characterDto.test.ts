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

  test.each([['an unknown gender', ['grammaticalGender'], 'other']] as const)(
    'rejects %s',
    (_name, path, value) => {
      expect(fromRecord(record(set([...path], value)))).toBeNull();
    },
  );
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
});

describe('toValidColumns', () => {
  test('keeps the things of the story and the spell slots spent, and refuses them misshapen', () => {
    const extras = { keepsakes: [{ name: 'Llave', quantity: 1 }], spentSlots: { '1': 2, pact: 1 } };
    const valid = { ...wizardCharacter(), ...extras };
    expect(toValidColumns(valid)?.data).toMatchObject(extras);
    expect(toValidColumns({ ...valid, keepsakes: ['Llave'] } as never)).toBeNull();
    expect(toValidColumns({ ...valid, spentSlots: { '1': 'dos' } } as never)).toBeNull();
  });

  test('gives the columns of a character, with the data as JSON carries it', () => {
    expect(toValidColumns(rich)).toStrictEqual({ ...toColumns(rich), data: dataOf(rich) });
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
});
