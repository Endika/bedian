import { describe, expect, test } from 'vitest';
import { formatUpdated, listModel } from '../../../../src/application/character/sheet/listModel';
import { sharedProfile } from '../../../fakes/fakeProfiles';

const profile = await sharedProfile();

describe('listModel', () => {
  test('a row for each character and a numbered label for each unreadable one', () => {
    const model = listModel(
      {
        characters: [
          {
            id: 'a',
            name: 'Aldara',
            profileId: 'srd-5.2',
            classes: [{ classId: 'fighter', level: 3 }],
            speciesId: 'human',
            backgroundId: 'soldier',
            grammaticalGender: 'feminine',
            updatedAt: '2026-12-12T10:00:00.000Z',
            portraitAssetId: 'asset-a',
          },
        ],
        unreadableIds: ['x', 'y'],
      },
      profile,
    );
    expect(model).toStrictEqual({
      rows: [
        {
          id: 'a',
          name: 'Aldara',
          line: 'Guerrera · Humana · Soldado',
          level: 3,
          updated: formatUpdated('2026-12-12T10:00:00.000Z'),
          portraitAssetId: 'asset-a',
          defaultPortrait: 'humano-f-combatiente',
        },
      ],
      unreadable: [
        { id: 'x', label: 'Pergamino ilegible 1' },
        { id: 'y', label: 'Pergamino ilegible 2' },
      ],
    });
    expect(formatUpdated('2026-12-12T10:00:00.000Z')).toMatch(/^12 de diciembre de 2026$/);
  });
});
