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
        trap: null,
        stepped: null,
        canFind: true,
        reveal: null,
      },
      {
        id: 'z2',
        kind: 'Secreto',
        title: 'Secreto',
        difficulty: NO_DIFFICULTY,
        marks: [],
        cells: [4],
        clue: null,
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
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
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
      },
    ]);
  });

  describe('of a trap and a zone that warns', () => {
    const zone = {
      id: 'z1',
      kind: 'trap' as const,
      name: 'Losa',
      dc: null,
      skillId: null,
      cells: [3],
      marks: [],
    };
    const one = (extra: object) =>
      secretRows(
        { version: 1, viewer: 'gm', view: 'gm', zones: [{ ...zone, ...extra }] },
        tokens,
        'ft',
      )[0];

    test.each([
      [{ armed: true, timesSprung: 0, pending: false }, 'Armada', true],
      [{ armed: true, timesSprung: 1, pending: false }, 'Armada · ha saltado una vez', true],
      [{ armed: false, timesSprung: 0, pending: false }, 'Desarmada', false],
      [{ armed: false, timesSprung: 3, pending: false }, 'Sin rearmar · ha saltado 3 veces', false],
      [
        { armed: false, timesSprung: 1, pending: true },
        'Sin rearmar · ha saltado una vez · falta aplicar su efecto',
        false,
      ],
    ])('says what became of %j', (trap, state, armed) => {
      expect(one({ trap })?.trap).toStrictEqual({ state, armed, pending: trap.pending });
    });

    test('says who stepped on a zone that warns, each once, and nothing when nobody has', () => {
      expect(one({ stepped: [T1, T2, T1] })?.stepped).toBe('Pisada por Ana, Una ficha');
      expect(one({ stepped: [] })?.stepped).toBeNull();
      expect(one({})?.stepped).toBeNull();
    });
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

describe('a creature that hides', () => {
  const wolf = (marks: { tokenId: string; score: number; dc: number; found: boolean }[]) => ({
    tokenId: 'lobo',
    name: 'Lobo',
    dc: 12,
    cells: [5, 6],
    marks,
  });
  const gm = (...hiding: ReturnType<typeof wolf>[]) =>
    secretRows({ version: 1, viewer: 'gm', view: 'gm', zones: [], hiding }, tokens, 'ft');

  test('is a row of the master’s panel with its name, its difficulty, its place and what each token made of it', () => {
    expect(gm(wolf([{ tokenId: T1, score: 9, dc: 12, found: false }]))).toStrictEqual([
      {
        id: 'lobo',
        kind: 'Criatura oculta',
        title: 'Lobo',
        difficulty: 'CD 12',
        marks: [{ tokenId: T1, text: 'Ana 9 contra 12', found: false }],
        cells: [5, 6],
        clue: null,
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
      },
    ]);
  });

  test('can be revealed once a token has noticed it, and not before', () => {
    expect(gm(wolf([]))[0]?.reveal).toBeNull();
    expect(gm(wolf([{ tokenId: T1, score: 9, dc: 12, found: false }]))[0]?.reveal).toBeNull();
    expect(
      gm(
        wolf([
          { tokenId: T1, score: 9, dc: 12, found: false },
          { tokenId: T2, score: 12, dc: 12, found: true },
        ]),
      )[0],
    ).toMatchObject({
      reveal: 'lobo',
      marks: [{ text: 'Ana 9 contra 12' }, { text: 'Una ficha 12 contra 12' }],
    });
  });

  test('comes after the zones', () => {
    const zone = {
      id: 'z',
      kind: 'secret' as const,
      name: 'Z',
      dc: 10,
      skillId: null,
      cells: [1],
      marks: [],
    };
    expect(
      secretRows(
        { version: 1, viewer: 'gm', view: 'gm', zones: [zone], hiding: [wolf([])] },
        tokens,
        'ft',
      ).map(({ id }) => id),
    ).toStrictEqual(['z', 'lobo']);
  });

  test('is, for anyone else, something that stirs where it is, with nothing to reveal', () => {
    expect(
      secretRows(
        {
          version: 1,
          viewer: 'party',
          view: 'found',
          zones: [{ id: 'z1', kind: 'secret', cells: [2] }],
          stirs: [{ id: 'stir-0', cells: [5, 6] }],
        },
        tokens,
        'ft',
      ).slice(1),
    ).toStrictEqual([
      {
        id: 'stir-0',
        kind: 'Algo se mueve ahí',
        title: 'Algo se mueve ahí',
        difficulty: null,
        marks: [],
        cells: [5, 6],
        clue: null,
        trap: null,
        stepped: null,
        canFind: false,
        reveal: null,
      },
    ]);
  });
});
