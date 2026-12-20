import { describe, expect, test } from 'vitest';
import { packMap } from '../../src/application/board/mapCodec';
import { composeFoundReader, type GmCompositionDeps } from '../../src/composition/composeGm';
import type { Zone } from '../../src/domain/board/GridMap';
import { openMap } from '../domain/board/moveFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const ARIA = 'a0000000-0000-4000-8000-000000000001';
const BRAN = 'a0000000-0000-4000-8000-000000000002';

const done = <T>(data: T) => Promise.resolve({ data, error: null });

const zones: Zone[] = [
  {
    id: 'puerta',
    kind: 'secret',
    name: 'Puerta del fondo',
    dc: 12,
    skillId: null,
    cells: [20],
    clue: { text: 'Un aire frío', sense: 'sight', feet: 10 },
  },
  { id: 'grieta', kind: 'secret', name: 'Grieta', dc: 12, skillId: null, cells: [40] },
  {
    id: 'losa',
    kind: 'trap',
    name: 'Losa',
    dc: 15,
    skillId: null,
    cells: [10],
    trap: {
      abilityId: 'dex',
      dc: 13,
      damage: '2d10',
      damageTypeId: 'bludgeoning',
      halfOnSuccess: true,
      conditionId: null,
      rearms: false,
    },
  },
];

const tokenRow = (id: string) => ({
  id,
  side: 'party',
  owner_id: 'u1',
  character_id: null,
  x: 1,
  y: 1,
  size: 1,
  category: 'medium',
  label: 'Aria',
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
});

function admin(withBoard = true) {
  const marks = [
    { zone_id: 'puerta', token_id: ARIA, score: 14, dc: 12, found: true },
    { zone_id: 'grieta', token_id: BRAN, score: 9, dc: 12, found: false },
  ];
  const states = [
    {
      zone_id: 'losa',
      armed: false,
      times_sprung: 1,
      pending_token_id: null,
      pending_key: null,
    },
  ];
  const from = (table: string) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: (column: string) => {
        if (table === 'tokens') return done([tokenRow(ARIA), tokenRow(BRAN)]);
        if (table === 'board_secret_states') return done(states);
        if (table === 'board_secret_marks' && column === 'board_id') {
          return Object.assign(done(marks), { eq: () => done([]) });
        }
        return chain;
      },
      maybeSingle: () =>
        done(
          table === 'boards' && withBoard
            ? {
                id: BOARD,
                campaign_id: CAMPAIGN,
                version: 4,
                schema_version: 3,
                background_asset_id: null,
                board_secrets: {
                  data: JSON.parse(JSON.stringify(packMap({ ...openMap(8, 8), zones }))),
                },
                campaigns: { profile_id: 'srd-5.2', active_board_id: BOARD },
              }
            : null,
        ),
    };
    return chain;
  };
  return { from } as unknown as GmCompositionDeps['admin'];
}

describe('the reader of what the party found, through the composition', () => {
  test('reads the whole map, the marks and the traps of the board, and tells what the tokens asked about found', async () => {
    const read = composeFoundReader(admin());
    expect(await read(BOARD, [ARIA, BRAN])).toStrictEqual([
      {
        zoneId: 'puerta',
        kind: 'secret',
        cells: [20],
        clue: { text: 'Un aire frío', sense: 'sight' },
        by: [ARIA],
      },
      { zoneId: 'losa', kind: 'trap', cells: [10], by: [] },
    ]);
  });

  test('tells a token only what it found, and the trap that went off in front of everybody', async () => {
    expect(await composeFoundReader(admin())(BOARD, [BRAN])).toStrictEqual([
      { zoneId: 'losa', kind: 'trap', cells: [10], by: [] },
    ]);
  });

  test('is none for a board that is not there', async () => {
    expect(await composeFoundReader(admin(false))(BOARD, [ARIA])).toBeNull();
  });
});
