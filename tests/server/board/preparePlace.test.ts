import { describe, expect, test } from 'vitest';
import type { PersonOfStory } from '../../../src/domain/board/encounter/peopleToPlace';
import { createPlaceManyHandler } from '../../../src/server/board/placeManyHandler';
import { createPlacePreparer } from '../../../src/server/board/preparePlace';
import { openMap } from '../../domain/board/moveFixtures';
import { BOARD, boardToken, table, visionFor } from './boardFixtures';

const SKELETON = { id: 'skeleton', name: 'Esqueleto', sizes: ['medium'] as const };

function setup(store = table({ tokens: [] })) {
  let next = 0;
  const profiles: string[] = [];
  const puts: unknown[] = [];
  const placeMany = createPlaceManyHandler({
    store,
    roles: store,
    roster: store,
    bestiary: store,
    visionFor,
    ambientScripts: new Set(),
    newId: () => `a9000000-0000-4000-8000-${String(++next).padStart(12, '0')}`,
  });
  const prepare = createPlacePreparer({
    boards: store,
    creaturesOf: async (profileId) => {
      profiles.push(profileId);
      return [SKELETON];
    },
    placeMany: (userId, body) => {
      puts.push(body);
      return placeMany(userId, body);
    },
  });
  const put = (
    foes: { monsterId: string; count: number; name?: string }[],
    people: (string | PersonOfStory)[] = [],
    user = 'gm',
    boardId = BOARD,
  ) =>
    prepare(user, boardId, {
      name: 'El osario',
      foes,
      people: people.map((person) => (typeof person === 'string' ? { name: person } : person)),
    });
  return { store, profiles, puts, put };
}

describe('the foes of a place on its board', () => {
  test('stand hidden on it, each with its creature, by the bestiary of its profile', async () => {
    const { store, profiles, put } = setup();
    expect(await put([{ monsterId: 'skeleton', count: 2 }])).toStrictEqual({
      hiddenFoes: 2,
      missingFoes: 0,
      people: 0,
      missingPeople: 0,
    });
    expect(profiles).toStrictEqual(['srd-5.2']);
    expect(
      store.board.tokens.map(({ label, side, monsterId, hidden }) => ({
        label,
        side,
        monsterId,
        hidden,
      })),
    ).toStrictEqual(
      ['Esqueleto 1', 'Esqueleto 2'].map((label) => ({
        label,
        side: 'foe',
        monsterId: 'skeleton',
        hidden: true,
      })),
    );
  });

  test('that the bestiary lacks or that have no room are counted as missing', async () => {
    const { store, put } = setup(table({ tokens: [] }, { ...openMap(2, 1), fog: false }));
    expect(
      await put([
        { monsterId: 'skeleton', count: 3 },
        { monsterId: 'no-such', count: 2 },
      ]),
    ).toStrictEqual({ hiddenFoes: 2, missingFoes: 3, people: 0, missingPeople: 0 });
    expect(store.board.tokens).toHaveLength(2);
  });

  test('are not asked to the board when none can be put', async () => {
    const { puts, put } = setup();
    expect(await put([{ monsterId: 'no-such', count: 2 }])).toStrictEqual({
      hiddenFoes: 0,
      missingFoes: 2,
      people: 0,
      missingPeople: 0,
    });
    expect(puts).toStrictEqual([]);
  });

  test('are no more than a paste can hold', async () => {
    const { put } = setup(table({ tokens: [] }, { ...openMap(20, 20), fog: false }));
    expect(await put([{ monsterId: 'skeleton', count: 70 }], ['Odila Marrec'])).toStrictEqual({
      hiddenFoes: 39,
      missingFoes: 31,
      people: 1,
      missingPeople: 0,
    });
  });

  test('are all missing when the board is not there or refuses them', async () => {
    const { put } = setup();
    const foes = [{ monsterId: 'skeleton', count: 2 }];
    const none = { hiddenFoes: 0, missingFoes: 2, people: 0, missingPeople: 1 };
    const people = ['Odila Marrec'];
    expect(await put(foes, people, 'gm', 'b0000000-0000-4000-8000-0000000000ff')).toStrictEqual(
      none,
    );
    expect(await put(foes, people, 'u1')).toStrictEqual(none);
  });
});

describe('the people of a place on its board', () => {
  test('wear the face they have in the story', async () => {
    const { store, put } = setup();
    await put([], [{ name: 'Odila', portrait: 'gente-curandera' }, 'Brann']);
    const faces = store.board.tokens.map(({ label, defaultPortrait }) => [label, defaultPortrait]);
    expect(faces).toContainEqual(['Odila', 'gente-curandera']);
    expect(faces).toContainEqual(['Brann', null]);
  });

  test('are not put twice when one of them is a foe by that name', async () => {
    const { put } = setup();
    const mara = { monsterId: 'skeleton', count: 1, name: 'Mara' };
    expect(await put([mara], ['Mara', 'Odila'])).toMatchObject({ hiddenFoes: 1, people: 1 });
  });

  const standing = (store: ReturnType<typeof table>) =>
    store.board.tokens.map(({ label, side, monsterId, hidden }) => [
      label,
      side,
      monsterId,
      hidden,
    ]);

  test('stand in plain sight as neutral tokens when no foe lurks there', async () => {
    const { store, put } = setup();
    expect(await put([], ['Ismena Corvo', 'Marga Peñalta'])).toStrictEqual({
      hiddenFoes: 0,
      missingFoes: 0,
      people: 2,
      missingPeople: 0,
    });
    expect(standing(store)).toStrictEqual([
      ['Ismena Corvo', 'neutral', null, false],
      ['Marga Peñalta', 'neutral', null, false],
    ]);
  });

  test('are not put again, nor counted as missing, when the map already had them', async () => {
    const { store, put } = setup(
      table({ tokens: [boardToken({ label: 'Ismena Corvo', side: 'neutral', ownerId: null })] }),
    );
    expect(await put([], ['Ismena Corvo'])).toStrictEqual({
      hiddenFoes: 0,
      missingFoes: 0,
      people: 0,
      missingPeople: 0,
    });
    expect(store.tokenWrites).toBe(0);
  });

  test('stand hidden where foes lurk', async () => {
    const { store, put } = setup();
    await put([{ monsterId: 'skeleton', count: 1 }], ['Odila Marrec']);
    expect(standing(store)).toStrictEqual([
      ['Odila Marrec', 'neutral', null, true],
      ['Esqueleto', 'foe', 'skeleton', true],
    ]);
  });
});
