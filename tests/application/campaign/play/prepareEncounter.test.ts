import { describe, expect, test } from 'vitest';
import type { BoardGateway } from '../../../../src/application/board/BoardGateway';
import { boardErrorMessage } from '../../../../src/application/board/boardMessages';
import type { BringOutcome } from '../../../../src/application/campaign/play/bringGroup';
import {
  ENCOUNTER_NOT_HERE_MESSAGE,
  ENCOUNTER_READY_MESSAGE,
} from '../../../../src/application/campaign/play/encounterMessages';
import {
  prepareEncounter,
  prepareOnArrival,
} from '../../../../src/application/campaign/play/prepareEncounter';
import type { GridMap, Terrain } from '../../../../src/domain/board/GridMap';
import type { MonsterIndexEntry } from '../../../../src/domain/rules/RuleProfile';
import { openMap } from '../../../domain/board/moveFixtures';
import { createFakeBoard } from '../../../fakes/fakeBoard';
import { BOARD, board, boardToken, T1 } from '../../../server/board/boardFixtures';

const CAMPAIGN = board().campaignId;
const MAP = 'e0000000-0000-4000-8000-000000000001';

const monster = (id: string, name: string, sizes = ['medium']): MonsterIndexEntry => ({
  id,
  name,
  challengeRating: 1,
  type: 'undead',
  sizes,
  swarmSize: null,
});
const MONSTERS = [
  monster('gul', 'Gul'),
  monster('ogro', 'Ogro', ['large']),
  monster('orco', 'Orco'),
];

const party = boardToken({ id: T1, x: 0, y: 0 });

function start(map: GridMap = openMap(12, 10), tokens = [party]) {
  const fake = createFakeBoard(board({ tokens }, map));
  fake.store.setRole('gm', 'gm');
  fake.store.setRole('u1', 'player');
  return { fake, gateway: fake.as('gm') };
}

const foesOnBoard = (fake: ReturnType<typeof createFakeBoard>) =>
  fake.store.board.tokens.filter((token) => token.monsterId !== null);

const encounter = (foeList: { monsterId: string; count: number }[], placeName = 'Cripta') => ({
  foeList,
  placeName,
  mapId: MAP,
});

describe('preparing an encounter on a board', () => {
  test('puts its foes on the board hidden, with their creature, side, size and number', async () => {
    const { fake, gateway } = start();
    const outcome = await prepareEncounter(
      gateway,
      CAMPAIGN,
      encounter([
        { monsterId: 'gul', count: 2 },
        { monsterId: 'ogro', count: 1 },
      ]),
      MONSTERS,
      BOARD,
    );
    expect(outcome).toStrictEqual({
      ok: true,
      message: 'Encuentro preparado: 2 × Gul y 1 × Ogro, ocultos.',
      placed: 3,
    });
    expect(
      foesOnBoard(fake).map(({ label, side, hidden, monsterId, category, size, speedFeet }) => ({
        label,
        side,
        hidden,
        monsterId,
        category,
        size,
        speedFeet,
      })),
    ).toStrictEqual([
      {
        label: 'Gul 1',
        side: 'foe',
        hidden: true,
        monsterId: 'gul',
        category: 'medium',
        size: 1,
        speedFeet: 30,
      },
      {
        label: 'Gul 2',
        side: 'foe',
        hidden: true,
        monsterId: 'gul',
        category: 'medium',
        size: 1,
        speedFeet: 30,
      },
      {
        label: 'Ogro',
        side: 'foe',
        hidden: true,
        monsterId: 'ogro',
        category: 'large',
        size: 2,
        speedFeet: 30,
      },
    ]);
  });

  test('does nothing the second time: the foes that are there count', async () => {
    const { fake, gateway } = start();
    const list = encounter([{ monsterId: 'gul', count: 2 }]);
    await prepareEncounter(gateway, CAMPAIGN, list, MONSTERS, BOARD);
    const version = fake.store.board.version;
    const again = await prepareEncounter(gateway, CAMPAIGN, list, MONSTERS, BOARD);
    expect(again).toStrictEqual({ ok: true, message: ENCOUNTER_READY_MESSAGE, placed: 0 });
    expect(foesOnBoard(fake)).toHaveLength(2);
    expect(fake.store.board.version).toBe(version);
  });

  test('puts the people who are there along with the foes', async () => {
    const { fake, gateway } = start();
    const list = { ...encounter([{ monsterId: 'gul', count: 1 }]), people: [{ name: 'Brisa' }] };
    expect(await prepareEncounter(gateway, CAMPAIGN, list, MONSTERS, BOARD)).toMatchObject({
      ok: true,
      placed: 2,
    });
    expect(
      fake.store.board.tokens.slice(1).map(({ label, side, hidden }) => [label, side, hidden]),
    ).toStrictEqual([
      ['Brisa', 'neutral', true],
      ['Gul', 'foe', true],
    ]);
  });

  test('puts once somebody who is there as a foe by that name', async () => {
    const { gateway } = start();
    const foe = { monsterId: 'gul', count: 1, name: 'Brisa' };
    const list = { ...encounter([foe]), people: [{ name: 'Brisa' }] };
    expect(await prepareEncounter(gateway, CAMPAIGN, list, MONSTERS, BOARD)).toMatchObject({
      placed: 1,
    });
  });

  test('says when nothing fits and writes nothing', async () => {
    const map = {
      ...openMap(12, 10),
      terrain: openMap(12, 10).terrain.map(
        (_, cell): Terrain => (cell === 0 ? 'normal' : 'impassable'),
      ),
    };
    const { fake, gateway } = start(map);
    const version = fake.store.board.version;
    const outcome = await prepareEncounter(
      gateway,
      CAMPAIGN,
      encounter([{ monsterId: 'gul', count: 2 }]),
      MONSTERS,
      BOARD,
    );
    expect(outcome).toStrictEqual({
      ok: false,
      message: 'No caben todos: faltan 2 × Gul.',
      placed: 0,
    });
    expect(fake.store.board.version).toBe(version);
  });

  test('says when only unknown creatures were asked for', async () => {
    const { gateway } = start();
    expect(
      await prepareEncounter(
        gateway,
        CAMPAIGN,
        encounter([{ monsterId: 'fantasma', count: 2 }]),
        MONSTERS,
        BOARD,
      ),
    ).toStrictEqual({ ok: false, message: 'No están en el bestiario: 2 × fantasma.', placed: 0 });
  });

  test('puts at most what one request holds and says how many were left', async () => {
    const { fake, gateway } = start(openMap(30, 30));
    const outcome = await prepareEncounter(
      gateway,
      CAMPAIGN,
      encounter([
        { monsterId: 'gul', count: 20 },
        { monsterId: 'ogro', count: 20 },
        { monsterId: 'orco', count: 5 },
      ]),
      MONSTERS,
      BOARD,
    );
    expect(outcome.placed).toBe(40);
    expect(outcome.message).toBe(
      'Encuentro preparado: 20 × Gul y 20 × Ogro, ocultos. No caben todos: faltan 5 × Orco.',
    );
    expect(foesOnBoard(fake)).toHaveLength(40);
  });

  test('says why the table refused, without leaving a foe half put', async () => {
    const { fake, gateway } = start();
    const refusing: BoardGateway = {
      ...gateway,
      placeMany: async () => ({ ok: false, error: 'stale_version' }),
    };
    expect(
      await prepareEncounter(
        refusing,
        CAMPAIGN,
        encounter([{ monsterId: 'gul', count: 1 }]),
        MONSTERS,
        BOARD,
      ),
    ).toStrictEqual({ ok: false, message: boardErrorMessage('stale_version'), placed: 0 });
    expect(foesOnBoard(fake)).toHaveLength(0);
  });

  test('is for the game master only', async () => {
    const { fake } = start();
    expect(
      await prepareEncounter(
        fake.as('u1'),
        CAMPAIGN,
        encounter([{ monsterId: 'gul', count: 1 }]),
        MONSTERS,
        BOARD,
      ),
    ).toMatchObject({ ok: false, placed: 0 });
    expect(foesOnBoard(fake)).toHaveLength(0);
  });
});

describe('finding the board of the place', () => {
  const listing = (
    gateway: BoardGateway,
    boards: Awaited<ReturnType<BoardGateway['listBoards']>>,
  ): BoardGateway => ({
    ...gateway,
    listBoards: async () => boards,
  });
  const summary = (over: { id?: string; active?: boolean; sourceMapId?: string | null }) => ({
    id: BOARD,
    name: 'Cripta',
    version: 7,
    createdAt: '2026-12-17T10:00:00.000Z',
    sourceMapId: MAP,
    active: true,
    ...over,
  });
  const ask = (gateway: BoardGateway) =>
    prepareEncounter(gateway, CAMPAIGN, encounter([{ monsterId: 'gul', count: 1 }]), MONSTERS);

  test('is the board the table is on, when it was made from the map of the place', async () => {
    const { fake, gateway } = start();
    const outcome = await ask(listing(gateway, { ok: true, value: [summary({})] }));
    expect(outcome.ok).toBe(true);
    expect(foesOnBoard(fake)).toHaveLength(1);
  });

  test.each([['came from another map', summary({ sourceMapId: 'other' })]])(
    'is not a board that %s',
    async (_, one) => {
      const { fake, gateway } = start();
      expect(await ask(listing(gateway, { ok: true, value: [one] }))).toStrictEqual({
        ok: false,
        message: ENCOUNTER_NOT_HERE_MESSAGE,
        placed: 0,
      });
      expect(foesOnBoard(fake)).toHaveLength(0);
    },
  );

  test('is not found when the boards cannot be listed', async () => {
    const { gateway } = start();
    expect(await ask(listing(gateway, { ok: false, error: 'network' }))).toMatchObject({
      ok: false,
      message: ENCOUNTER_NOT_HERE_MESSAGE,
    });
  });
});

describe('preparing the encounters of a place the AI game master arrives at', () => {
  const arrived = (over: Partial<BringOutcome>): BringOutcome => ({
    ok: true,
    message: 'La mesa está en la escena.',
    ...over,
  });
  const list = encounter([{ monsterId: 'gul', count: 1 }]);

  test('puts them on a board that has just been made and adds it to what is said', async () => {
    const { fake, gateway } = start();
    const outcome = await prepareOnArrival(
      gateway,
      CAMPAIGN,
      arrived({ arrival: { boardId: BOARD, created: true } }),
      list,
      MONSTERS,
    );
    expect(outcome).toStrictEqual({
      ok: true,
      message: 'La mesa está en la escena. Encuentro preparado: 1 × Gul, ocultos.',
      arrival: { boardId: BOARD, created: true },
    });
    expect(foesOnBoard(fake)).toHaveLength(1);
  });

  test('has nothing to do for a place with no foes', async () => {
    const { gateway } = start();
    const trip = arrived({ arrival: { boardId: BOARD, created: true } });
    expect(await prepareOnArrival(gateway, CAMPAIGN, trip, encounter([]), MONSTERS)).toBe(trip);
  });
});
