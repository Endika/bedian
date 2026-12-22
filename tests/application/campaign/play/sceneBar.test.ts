import { expect, test } from 'vitest';
import {
  groupSceneId,
  nextStop,
  sceneBar,
  scenePicker,
} from '../../../../src/application/campaign/play/sceneBar';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const map = (mapId: string) => ({
  id: mapId,
  name: 'Mapa',
  width: 10,
  height: 8,
  updatedAt: '2026-12-16T10:00:00.000Z',
});
const place = (n: number, name: string, mapId: string | null) => ({
  id: id(n),
  name,
  description: '',
  secret: '',
  mapId,
});
const encounter = (n: number, placeId: string | null, foes: number) => ({
  ...makeDossier().encounters[0]!,
  id: id(n),
  title: `Encuentro ${n}`,
  placeId,
  foeList: foes === 0 ? [] : [{ monsterId: 'gul', count: foes }],
});

const dossier = (overrides: Partial<Dossier> = {}): Dossier =>
  makeDossier({
    scenes: [
      { id: id(10), title: 'Puerto', summary: '', placeIds: [id(20)], npcIds: [], treasureIds: [] },
      {
        id: id(11),
        title: 'Cripta',
        summary: '',
        placeIds: [id(21), id(22), id(23), id(99)],
        npcIds: [],
        treasureIds: [],
      },
      { id: id(12), title: 'Puente', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
    ],
    places: [
      place(20, 'Muelle', id(90)),
      place(21, 'Nave', id(91)),
      place(22, '', id(92)),
      place(23, 'Perdido', id(95)),
    ],
    encounters: [
      encounter(30, id(21), 2),
      encounter(31, id(21), 0),
      encounter(32, id(22), 1),
      encounter(33, null, 1),
    ],
    ...overrides,
  });
const owned = [map(id(90)), map(id(91)), map(id(92))];

test('has no bar for a dossier without scenes', () => {
  expect(sceneBar(dossier({ scenes: [] }), owned, null, null, null, null)).toBeNull();
});

test('opens the scene asked for, with its position, its neighbours and its title', () => {
  const bar = sceneBar(dossier(), owned, id(11), id(10), null, null);
  expect(bar).toMatchObject({
    id: id(11),
    number: 2,
    total: 3,
    title: 'Cripta',
    previousId: id(10),
    nextId: id(12),
  });
});

test('opens the first scene when it is the one asked for, whatever scene the group is in', () => {
  expect(sceneBar(dossier(), owned, id(10), id(11), id(91), null)?.id).toBe(id(10));
});

test('has no neighbour before the first scene nor after the last', () => {
  expect(sceneBar(dossier(), owned, id(10), null, null, null)).toMatchObject({
    previousId: null,
    nextId: id(11),
  });
  expect(sceneBar(dossier(), owned, id(12), null, null, null)).toMatchObject({
    previousId: id(11),
    nextId: null,
  });
});

test('opens the scene the group is in when none is asked for, or when it is gone', () => {
  expect(sceneBar(dossier(), owned, null, id(11), id(91), null)?.id).toBe(id(11));
  expect(sceneBar(dossier(), owned, id(77), id(11), id(91), null)?.id).toBe(id(11));
});

test('opens the first scene when the group is in none and none is asked for', () => {
  expect(sceneBar(dossier(), owned, null, null, null, null)?.id).toBe(id(10));
  expect(sceneBar(dossier(), owned, null, id(77), null, null)?.id).toBe(id(10));
});

test('says whether the group is in the scene open, by the board it plays on', () => {
  expect(sceneBar(dossier(), owned, id(11), id(11), id(91), null)?.here).toBe(true);
  expect(sceneBar(dossier(), owned, id(11), id(10), id(90), null)?.here).toBe(false);
});

test('the group is where its board is, not where the scene last noted says', () => {
  const stale = sceneBar(dossier(), owned, id(11), id(11), id(90), null);
  expect(stale?.here).toBe(false);
  expect(stale?.group).toBe('Puerto');
  expect(sceneBar(dossier(), owned, null, id(11), id(90), null)?.id).toBe(id(10));
});

test('the group is in the scene last noted when its board is a place of that scene', () => {
  const shared = dossier({
    scenes: [
      { id: id(10), title: 'Puerto', summary: '', placeIds: [id(21)], npcIds: [], treasureIds: [] },
      { id: id(11), title: 'Cripta', summary: '', placeIds: [id(21)], npcIds: [], treasureIds: [] },
    ],
  });
  expect(groupSceneId(shared, id(11), id(91))).toBe(id(11));
  expect(groupSceneId(shared, id(77), id(91))).toBe(id(10));
});

test('names where the group is: its scene, else the board it plays on, else nothing', () => {
  expect(sceneBar(dossier(), owned, id(10), null, id(91), 'La nave')?.group).toBe('Cripta');
  expect(sceneBar(dossier(), owned, id(10), id(10), id(90), 'Muelle')?.group).toBe('Puerto');
  expect(sceneBar(dossier(), owned, id(10), id(10), id(96), 'Otro')?.group).toBe('Otro');
  expect(sceneBar(dossier(), owned, id(10), id(10), null, null)?.group).toBeNull();
});

test('lists the places with a map of the library, named, and leaves out the rest', () => {
  const bar = sceneBar(dossier(), owned, id(11), null, null, null);
  expect(bar?.places.map(({ id: placeId, name, mapId }) => [placeId, name, mapId])).toStrictEqual([
    [id(21), 'Nave', id(91)],
    [id(22), 'Escena 2', id(92)],
  ]);
});

test('a place without a map has none, and neither has a scene without places', () => {
  expect(
    sceneBar(dossier({ places: [place(20, 'Muelle', null)] }), owned, id(10), null, null, null)
      ?.places,
  ).toStrictEqual([]);
  expect(sceneBar(dossier(), owned, id(12), null, null, null)?.places).toStrictEqual([]);
});

test('a place carries only the encounters that name foes', () => {
  const [nave, sinNombre] = sceneBar(dossier(), owned, id(11), null, null, null)?.places ?? [];
  expect(nave?.encounters.map(({ id: encounterId }) => encounterId)).toStrictEqual([id(30)]);
  expect(sinNombre?.encounters.map(({ id: encounterId }) => encounterId)).toStrictEqual([id(32)]);
});

test('offers the encounters of the place the table is on once the group is in the scene', () => {
  const bar = sceneBar(dossier(), owned, id(11), id(11), id(91), null);
  expect(bar?.at?.id).toBe(id(21));
  expect(bar?.encounters.map(({ id: encounterId }) => encounterId)).toStrictEqual([id(30)]);
});

test('offers no encounter while the group is elsewhere, or the table is on no place of the scene', () => {
  expect(sceneBar(dossier(), owned, id(11), id(10), id(90), null)?.encounters).toStrictEqual([]);
  const away = sceneBar(dossier(), owned, id(11), id(11), id(95), null);
  expect(away?.at).toBeNull();
  expect(away?.encounters).toStrictEqual([]);
  expect(sceneBar(dossier(), owned, id(11), id(11), null, null)?.at).toBeNull();
});

test('the picker has every scene in order with its title, summary and the mark of the current one', () => {
  const scenes = scenePicker(
    dossier({
      scenes: [
        { id: id(10), title: 'Puerto', summary: 'Sal.', placeIds: [], npcIds: [], treasureIds: [] },
        { id: id(11), title: 'Cripta', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      ],
    }),
    owned,
    id(11),
  );
  expect(
    scenes.map(({ id: sceneId, number, title, summary, current }) => [
      sceneId,
      number,
      title,
      summary,
      current,
    ]),
  ).toStrictEqual([
    [id(10), 1, 'Puerto', 'Sal.', false],
    [id(11), 2, 'Cripta', '', true],
  ]);
});

test('the picker lists every place of a scene, those without a map too, and drops the ones the dossier lost', () => {
  const scene = scenePicker(dossier(), owned, null)[1];
  expect(scene?.places.map(({ id: placeId, name, mapId }) => [placeId, name, mapId])).toStrictEqual(
    [
      [id(21), 'Nave', id(91)],
      [id(22), 'Escena 2', id(92)],
      [id(23), 'Perdido', null],
    ],
  );
});

test('the picker gives a place without a map none, and keeps the encounters of each place', () => {
  const [scene] = scenePicker(dossier({ places: [place(20, 'Muelle', null)] }), owned, null);
  expect(scene?.places).toStrictEqual([
    { id: id(20), name: 'Muelle', mapId: null, encounters: [] },
  ]);
  const nave = scenePicker(dossier(), owned, null)[1]?.places[0];
  expect(nave?.encounters.map(({ id: encounterId }) => encounterId)).toStrictEqual([id(30)]);
});

test('the picker has no scenes for a dossier without them', () => {
  expect(scenePicker(dossier({ scenes: [] }), owned, null)).toStrictEqual([]);
});

test('a board that comes from no map puts the group in no scene, even beside a place with no map', () => {
  const unmapped = dossier({ places: [place(20, 'Muelle', null)] });
  expect(groupSceneId(unmapped, id(10), null)).toBeNull();
});

test('the next stop is the scene after the position, with the first place that has a map', () => {
  const scenes = scenePicker(dossier(), owned, null);
  expect(nextStop(scenes, 1)).toMatchObject({
    scene: { id: id(11) },
    place: { id: id(21), mapId: id(91) },
  });
});

test('the next stop has no place when the scene has none with a map, and none after the last scene', () => {
  const scenes = scenePicker(dossier(), owned, null);
  expect(nextStop(scenes, 2)).toMatchObject({ scene: { id: id(12) }, place: null });
  expect(nextStop(scenes, 3)).toBeNull();
  const unmapped = scenePicker(dossier({ places: [place(21, 'Nave', null)] }), owned, null);
  expect(nextStop(unmapped, 1)?.place).toBeNull();
});
