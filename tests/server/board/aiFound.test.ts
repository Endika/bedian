import { describe, expect, test } from 'vitest';
import type { GridMap, Zone } from '../../../src/domain/board/GridMap';
import { createFoundReader } from '../../../src/server/board/aiFound';
import type { StoredMark } from '../../../src/server/board/ports';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { BOARD, board, T1, T2 } from './boardFixtures';

const zone = (id: string, kind: Zone['kind'], dc: number | null, cells: number[]): Zone => ({
  id,
  kind,
  name: `Nombre de ${id}`,
  dc,
  skillId: null,
  cells,
  ...(kind === 'secret' || kind === 'trap'
    ? { clue: { text: `Pista de ${id}`, sense: 'sight' as const, feet: 10 } }
    : {}),
  ...(kind === 'trap'
    ? {
        trap: {
          abilityId: 'dex',
          dc: 13,
          damage: '2d10',
          damageTypeId: 'bludgeoning',
          halfOnSuccess: true,
          conditionId: null,
          rearms: false,
        },
      }
    : {}),
});

const map = (): GridMap => ({
  ...openMap(8, 8),
  zones: [
    zone('puerta', 'secret', 12, [20, 21]),
    zone('grieta', 'secret', 10, [40]),
    zone('losa', 'trap', 15, [10]),
    zone('aviso', 'trigger', null, [30]),
  ],
});

const mark = (zoneId: string, tokenId: string, score: number, dc: number): StoredMark => ({
  zoneId,
  tokenId,
  score,
  dc,
  found: score >= dc,
});

function setup(marks: StoredMark[] = []) {
  const store = createFakeBoardStore(board({}, map()));
  store.marks.push(...marks);
  const traps = createFakeTraps();
  return { store, traps, read: createFoundReader({ store, traps: traps.deps.states }) };
}

describe('what an AI is told of what the party found', () => {
  test('is the zones where one of the tokens met the difficulty, with its words and who found it', async () => {
    const { read } = setup([mark('puerta', T1, 14, 12), mark('puerta', T2, 13, 12)]);
    expect(await read(BOARD, [T1, T2])).toStrictEqual([
      {
        zoneId: 'puerta',
        kind: 'secret',
        cells: [20, 21],
        clue: { text: 'Pista de puerta', sense: 'sight' },
        by: [T1, T2],
      },
    ]);
  });

  test('says nothing of a zone nobody found, of one that was missed, nor of its difficulty or its name', async () => {
    const { read } = setup([mark('puerta', T1, 8, 12)]);
    const told = await read(BOARD, [T1, T2]);
    expect(told).toStrictEqual([]);
    expect(JSON.stringify(told)).not.toMatch(/dc|score|Nombre|grieta|losa|aviso/);
  });

  test('is only what the tokens asked about found, whoever else did', async () => {
    const { read } = setup([mark('puerta', T1, 14, 12), mark('grieta', T2, 14, 10)]);
    expect(await read(BOARD, [T2])).toStrictEqual([
      {
        zoneId: 'grieta',
        kind: 'secret',
        cells: [40],
        clue: { text: 'Pista de grieta', sense: 'sight' },
        by: [T2],
      },
    ]);
    expect(await read(BOARD, [])).toStrictEqual([]);
  });

  test('tells a trap that went off to every token, found by nobody and with no words', async () => {
    const { read, traps } = setup([mark('puerta', T1, 14, 12)]);
    traps.fake.read = {
      states: [
        {
          zoneId: 'losa',
          armed: false,
          timesSprung: 1,
          pendingTokenId: null,
          pendingKey: null,
        },
      ],
      stepped: [],
    };
    expect(await read(BOARD, [T2])).toStrictEqual([
      { zoneId: 'losa', kind: 'trap', cells: [10], by: [] },
    ]);
  });

  test('tells a trap that was found and went off by who found it, and with its words', async () => {
    const { read, traps } = setup([mark('losa', T1, 16, 15)]);
    traps.fake.read = {
      states: [
        { zoneId: 'losa', armed: true, timesSprung: 2, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [],
    };
    expect(await read(BOARD, [T1, T2])).toStrictEqual([
      {
        zoneId: 'losa',
        kind: 'trap',
        cells: [10],
        clue: { text: 'Pista de losa', sense: 'sight' },
        by: [T1],
      },
    ]);
  });

  test('is told without the traps when they cannot be read, and when there are none to read', async () => {
    const failing = setup([mark('puerta', T1, 14, 12)]);
    failing.traps.fake.failRead = true;
    expect(await failing.read(BOARD, [T1])).toHaveLength(1);
    const store = createFakeBoardStore(board({}, map()));
    store.marks.push(mark('puerta', T1, 14, 12));
    expect(await createFoundReader({ store })(BOARD, [T1])).toHaveLength(1);
  });

  test('names each zone for the tokens that found that one, and only those asked about', async () => {
    const { read } = setup([
      mark('puerta', T1, 14, 12),
      mark('puerta', T2, 13, 12),
      mark('grieta', T2, 11, 10),
      mark('grieta', T1, 4, 10),
    ]);
    expect(await read(BOARD, [T1, T2])).toMatchObject([
      { zoneId: 'puerta', by: [T1, T2] },
      { zoneId: 'grieta', by: [T2] },
    ]);
    expect(await read(BOARD, [T2])).toMatchObject([
      { zoneId: 'puerta', by: [T2] },
      { zoneId: 'grieta', by: [T2] },
    ]);
  });

  test('does not count as its finder a token that was there and missed it, when the trap went off', async () => {
    const { read, traps } = setup([mark('losa', T1, 5, 15), mark('puerta', T2, 14, 12)]);
    traps.fake.read = {
      states: [
        { zoneId: 'losa', armed: true, timesSprung: 1, pendingTokenId: null, pendingKey: null },
      ],
      stepped: [],
    };
    expect(await read(BOARD, [T1, T2])).toMatchObject([
      { zoneId: 'puerta', by: [T2] },
      { zoneId: 'losa', by: [] },
    ]);
  });

  test('is null for a board that is not there', async () => {
    const { read } = setup();
    expect(await read('b0000000-0000-4000-8000-0000000000ff', [T1])).toBeNull();
  });
});
