import { describe, expect, test } from 'vitest';
import { NO_DIFFICULTY, secretRows } from '../../../../src/application/board/secrets/secretRows';
import { boardToken, T1, T2 } from '../../../server/board/boardFixtures';

const tokens = [boardToken({ id: T1, label: 'Ana' })];

describe('the panel of secrets', () => {
  test('gives the master each zone with its difficulty and what each token made of it', () => {
    expect(
      secretRows(
        {
          version: 1,
          viewer: 'gm',
          view: 'gm',
          zones: [
            {
              id: 'z1',
              kind: 'trap',
              name: 'Losa suelta',
              dc: 15,
              skillId: 'perception',
              cells: [3],
              marks: [
                { tokenId: T1, score: 12, dc: 15, found: false },
                { tokenId: T2, score: 17, dc: 15, found: true },
              ],
            },
            { id: 'z2', kind: 'secret', name: '', dc: null, skillId: null, cells: [4], marks: [] },
          ],
        },
        tokens,
      ),
    ).toStrictEqual([
      {
        id: 'z1',
        kind: 'Trampa',
        title: 'Losa suelta',
        difficulty: 'CD 15',
        marks: [
          { tokenId: T1, text: 'Ana 12 contra 15', found: false },
          { tokenId: T2, text: 'Una ficha 17 contra 15', found: true },
        ],
        cells: [3],
      },
      {
        id: 'z2',
        kind: 'Secreto',
        title: 'Secreto',
        difficulty: NO_DIFFICULTY,
        marks: [],
        cells: [4],
      },
    ]);
  });

  test('gives anyone else’s view only the kind and the place of what was found', () => {
    expect(
      secretRows(
        {
          version: 1,
          viewer: 'party',
          view: 'found',
          zones: [{ id: 'z1', kind: 'secret', cells: [2] }],
        },
        tokens,
      ),
    ).toStrictEqual([
      { id: 'z1', kind: 'Secreto', title: 'Secreto', difficulty: null, marks: [], cells: [2] },
    ]);
  });
});
