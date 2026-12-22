import { expect, test } from 'vitest';
import { sceneCards } from '../../../../src/application/campaign/play/sceneCards';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const map = (mapId: string) => ({
  id: mapId,
  name: 'Mapa',
  width: 10,
  height: 8,
  updatedAt: '2026-12-16T10:00:00.000Z',
});

const place = (n: number, mapId: string | null) => ({
  id: id(n),
  name: `Lugar ${n}`,
  description: '',
  secret: '',
  mapId,
});

const dossier = (overrides: Partial<Dossier>): Dossier => makeDossier(overrides);

test('has a card per scene, numbered from 1 in the order of the dossier, with its title and summary', () => {
  const cards = sceneCards(
    dossier({
      scenes: [
        {
          id: id(10),
          title: 'El puerto',
          summary: 'Gaviotas.',
          placeIds: [],
          npcIds: [],
          treasureIds: [],
        },
        { id: id(11), title: 'La cripta', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    }),
    [],
    null,
  );
  expect(
    cards.map(({ id: sceneId, number, title, summary }) => [sceneId, number, title, summary]),
  ).toStrictEqual([
    [id(10), 1, 'El puerto', 'Gaviotas.'],
    [id(11), 2, 'La cripta', ''],
  ]);
});

test('has no cards for a dossier without scenes', () => {
  expect(sceneCards(dossier({ scenes: [] }), [], null)).toStrictEqual([]);
});

test('a scene with no place has no place and no map', () => {
  const [card] = sceneCards(dossier({}), [], null);
  expect(card?.place).toBeNull();
  expect(card?.map).toStrictEqual({ kind: 'none' });
});

test('a place with no map says so', () => {
  const [card] = sceneCards(
    dossier({
      scenes: [
        { id: id(10), title: 'A', summary: '', placeIds: [id(2)], npcIds: [], treasureIds: [] },
      ],
    }),
    [],
    null,
  );
  expect(card?.place?.id).toBe(id(2));
  expect(card?.map).toStrictEqual({ kind: 'none' });
});

test('shows the map of the place as the library has it, or says it is missing', () => {
  const scenes = [
    { id: id(10), title: 'A', summary: '', placeIds: [id(2)], npcIds: [], treasureIds: [] },
  ];
  const places = [place(2, id(90))];
  expect(sceneCards(dossier({ scenes, places }), [map(id(90))], null)[0]?.map).toStrictEqual({
    kind: 'linked',
    map: map(id(90)),
  });
  expect(sceneCards(dossier({ scenes, places }), [], null)[0]?.map).toStrictEqual({
    kind: 'missing',
  });
});

test('goes to the first place that has a map, or else to the first place', () => {
  const places = [place(2, null), place(3, id(90)), place(4, id(91))];
  const named = (...placeIds: string[]) =>
    sceneCards(
      dossier({
        scenes: [{ id: id(10), title: 'A', summary: '', placeIds, npcIds: [], treasureIds: [] }],
        places,
      }),
      [map(id(90)), map(id(91))],
      null,
    )[0]?.place?.id;
  expect(named(id(2), id(3), id(4))).toBe(id(3));
  expect(named(id(2))).toBe(id(2));
  expect(named(id(4), id(3))).toBe(id(4));
});

test('ignores a place the dossier no longer has', () => {
  const [card] = sceneCards(
    dossier({
      scenes: [
        {
          id: id(10),
          title: 'A',
          summary: '',
          placeIds: [id(77), id(2)],
          npcIds: [],
          treasureIds: [],
        },
      ],
    }),
    [],
    null,
  );
  expect(card?.place?.id).toBe(id(2));
});

test('marks only the scene the group is in', () => {
  const cards = sceneCards(
    dossier({
      scenes: [
        { id: id(10), title: 'A', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
        { id: id(11), title: 'B', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    }),
    [],
    id(11),
  );
  expect(cards.map((card) => card.current)).toStrictEqual([false, true]);
  expect(sceneCards(dossier({}), [], null)[0]?.current).toBe(false);
});

test('lists the encounters of the place of the card that name foes, in the dossier order', () => {
  const encounter = (n: number, placeId: string | null, foes: number) => ({
    id: id(n),
    title: `Encuentro ${n}`,
    foes: '',
    notes: '',
    placeId,
    foeList: Array.from({ length: foes }, () => ({ monsterId: 'gul', count: 1 })),
  });
  const cards = sceneCards(
    dossier({
      scenes: [
        { id: id(10), title: 'Uno', summary: '', placeIds: [id(1)], npcIds: [], treasureIds: [] },
        { id: id(11), title: 'Dos', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
      places: [place(1, null), place(2, null)],
      encounters: [
        encounter(20, id(1), 1),
        encounter(21, id(2), 1),
        encounter(22, id(1), 0),
        encounter(23, null, 1),
        encounter(24, id(1), 2),
      ],
    }),
    [],
    null,
  );
  expect(cards[0]?.encounters.map(({ id: encounterId }) => encounterId)).toStrictEqual([
    id(20),
    id(24),
  ]);
  expect(cards[1]?.encounters).toStrictEqual([]);
});
