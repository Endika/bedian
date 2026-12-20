import { describe, expect, test } from 'vitest';
import type { Trap, Zone } from '../../../src/domain/board/GridMap';
import { createTrapFinisher, type Pending } from '../../../src/server/board/trapFinish';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTraps } from '../../fakes/fakeTrapStates';
import { BOARD, board, T1 } from './boardFixtures';

const trap = (over: Partial<Trap> = {}): Trap => ({
  abilityId: 'dex',
  dc: 13,
  damage: '2d10',
  damageTypeId: 'bludgeoning',
  halfOnSuccess: true,
  conditionId: null,
  rearms: false,
  ...over,
});

const zones: Zone[] = [
  { id: 'losa', kind: 'trap', name: 'Losa', dc: 12, skillId: null, cells: [9], trap: trap() },
  {
    id: 'red',
    kind: 'trap',
    name: 'Red',
    dc: 12,
    skillId: null,
    cells: [10],
    trap: trap({ abilityId: 'str', dc: 17 }),
  },
  { id: 'vieja', kind: 'trap', name: 'Vieja', dc: 12, skillId: null, cells: [11] },
];

const finish = async (
  pending: Pending[],
  setup: (traps: ReturnType<typeof createFakeTraps>) => void = () => {},
) => {
  const traps = createFakeTraps();
  setup(traps);
  await createTrapFinisher(traps.deps)(board({ id: BOARD }, { ...openMap(8, 8), zones }), pending);
  return traps.fake;
};

describe('finishing the effects of the traps', () => {
  test('writes the effect of the zone each one names, whichever place it has among the zones', async () => {
    const fake = await finish([
      { zoneId: 'red', tokenId: T1, key: 'k-red' },
      { zoneId: 'losa', tokenId: T1, key: 'k-losa' },
    ]);
    expect(fake.effects.map(({ key, request }) => [key, request])).toStrictEqual([
      ['k-red', expect.objectContaining({ kind: 'save', abilityId: 'str', dc: 17, label: 'Red' })],
      [
        'k-losa',
        expect.objectContaining({ kind: 'save', abilityId: 'dex', dc: 13, label: 'Losa' }),
      ],
    ]);
    expect(fake.settles.map(({ key }) => key)).toStrictEqual(['k-red', 'k-losa']);
  });

  test('lets go of a trap with no zone, no effect or no token, without writing anything', async () => {
    const fake = await finish([
      { zoneId: 'gone', tokenId: T1, key: 'k-1' },
      { zoneId: 'vieja', tokenId: T1, key: 'k-2' },
      { zoneId: 'losa', tokenId: null, key: 'k-3' },
    ]);
    expect(fake.effects).toStrictEqual([]);
    expect(fake.settles.map(({ key }) => key)).toStrictEqual(['k-1', 'k-2', 'k-3']);
  });

  test('lets go of an effect that trying again does not mend, and keeps one that may still be written', async () => {
    const final = await finish([{ zoneId: 'losa', tokenId: T1, key: 'k' }], ({ fake }) => {
      fake.answer = { ok: false, error: 'token_not_found' };
    });
    expect(final.settles).toHaveLength(1);
    const again = await finish([{ zoneId: 'losa', tokenId: T1, key: 'k' }], ({ fake }) => {
      fake.answer = { ok: false, error: 'unavailable' };
    });
    expect(again.settles).toStrictEqual([]);
  });

  test('keeps an effect that threw, and goes on with the next', async () => {
    const fake = await finish(
      [
        { zoneId: 'losa', tokenId: T1, key: 'k-1' },
        { zoneId: 'red', tokenId: T1, key: 'k-2' },
      ],
      ({ fake: state }) => {
        state.answer = new Error('down');
      },
    );
    expect(fake.effects).toHaveLength(2);
    expect(fake.settles).toStrictEqual([]);
  });

  test('goes on when a trap cannot be let go', async () => {
    const fake = await finish(
      [
        { zoneId: 'losa', tokenId: T1, key: 'k-1' },
        { zoneId: 'red', tokenId: T1, key: 'k-2' },
      ],
      ({ fake: state }) => {
        state.failSettle = true;
      },
    );
    expect(fake.effects).toHaveLength(2);
  });
});
