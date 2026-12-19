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
        'ft',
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
        clue: null,
      },
      {
        id: 'z2',
        kind: 'Secreto',
        title: 'Secreto',
        difficulty: NO_DIFFICULTY,
        marks: [],
        cells: [4],
        clue: null,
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
        'ft',
      ),
    ).toStrictEqual([
      {
        id: 'z1',
        kind: 'Secreto',
        title: 'Secreto',
        difficulty: null,
        marks: [],
        cells: [2],
        clue: null,
      },
    ]);
  });

  test('says the sense and the words of a clue, and its reach only to the master', () => {
    const [whole] = secretRows(
      {
        version: 1,
        viewer: 'gm',
        view: 'gm',
        zones: [
          {
            id: 'z1',
            kind: 'trap',
            name: 'Losa',
            dc: 15,
            skillId: null,
            cells: [3],
            marks: [],
            clue: { text: 'Un siseo tras el muro', sense: 'sound', feet: 20 },
          },
        ],
      },
      tokens,
      'ft',
    );
    expect(whole?.clue).toStrictEqual({
      sense: 'Oído',
      text: 'Un siseo tras el muro',
      reach: '20 pies',
    });
    const [metric] = secretRows(
      {
        version: 1,
        viewer: 'gm',
        view: 'gm',
        zones: [
          {
            id: 'z1',
            kind: 'trap',
            name: 'Losa',
            dc: 15,
            skillId: null,
            cells: [3],
            marks: [],
            clue: { text: 'Un siseo', sense: 'sound', feet: 20 },
          },
        ],
      },
      tokens,
      'm',
    );
    expect(metric?.clue?.reach).toBe('6 m');
    const [found] = secretRows(
      {
        version: 1,
        viewer: 'party',
        view: 'found',
        zones: [
          { id: 'z1', kind: 'trap', cells: [3], clue: { text: 'Un olor a humo', sense: 'smell' } },
        ],
      },
      tokens,
      'ft',
    );
    expect(found?.clue).toStrictEqual({ sense: 'Olfato', text: 'Un olor a humo', reach: null });
    const [seen] = secretRows(
      {
        version: 1,
        viewer: 'party',
        view: 'found',
        zones: [
          { id: 'z1', kind: 'secret', cells: [3], clue: { text: 'Un arañazo', sense: 'sight' } },
        ],
      },
      tokens,
      'ft',
    );
    expect(seen?.clue?.sense).toBe('Vista');
  });
});
