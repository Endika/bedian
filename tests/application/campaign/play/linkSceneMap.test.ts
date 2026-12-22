import { expect, test } from 'vitest';
import { linkSceneMap, sceneLabel } from '../../../../src/application/campaign/play/linkSceneMap';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const withPlace = () =>
  makeDossier({
    scenes: [
      {
        id: id(1),
        title: 'La entrada',
        summary: '',
        placeIds: [id(2)],
        npcIds: [],
        treasureIds: [],
      },
    ],
  });

test('puts the map on the place the scene goes to and changes nothing else', () => {
  const before = withPlace();
  const after = linkSceneMap(before, id(1), id(2), id(90));
  expect(after.places).toStrictEqual([{ ...before.places[0], mapId: id(90) }]);
  expect(after.scenes).toStrictEqual(before.scenes);
  expect(before.places[0]?.mapId).toBeNull();
});

test('leaves the other places as they are', () => {
  const other = { id: id(20), name: 'Otro', description: '', secret: '', mapId: id(91) };
  const before = { ...withPlace(), places: [...withPlace().places, other] };
  const after = linkSceneMap(before, id(1), id(2), id(90));
  expect(after.places).toStrictEqual([{ ...before.places[0], mapId: id(90) }, other]);
  expect(after.scenes).toStrictEqual(before.scenes);
});

test('gives a scene with no place one, with the map', () => {
  const before = makeDossier();
  const after = linkSceneMap(before, id(1), id(30), id(90));
  expect(after.places.at(-1)).toStrictEqual({
    id: id(30),
    name: 'Escena 1',
    description: '',
    secret: '',
    mapId: id(90),
  });
  expect(after.scenes[0]?.placeIds).toStrictEqual([id(30)]);
  expect(after.places).toHaveLength(before.places.length + 1);
});

test('adds the new place only to its own scene', () => {
  const second = {
    id: id(11),
    title: 'Otra',
    summary: '',
    placeIds: [],
    npcIds: [],
    treasureIds: [],
  };
  const before = makeDossier({
    scenes: [
      { id: id(1), title: 'La entrada', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      second,
    ],
  });
  expect(linkSceneMap(before, id(1), id(30), id(90)).scenes[1]).toStrictEqual(second);
});

test('does nothing for a scene that is not there', () => {
  const before = makeDossier();
  expect(linkSceneMap(before, id(55), id(30), id(90))).toBe(before);
});

test('names the place made for a scene after its position, never after its title or summary', () => {
  const second = {
    id: id(11),
    title: 'El traidor es Marta',
    summary: 'Ella lo planeó.',
    placeIds: [],
    npcIds: [],
    treasureIds: [],
  };
  const before = makeDossier({
    scenes: [
      { id: id(1), title: 'La entrada', summary: '', placeIds: [], npcIds: [], treasureIds: [] },
      second,
    ],
  });
  const place = linkSceneMap(before, id(11), id(30), id(90)).places.at(-1);
  expect(place?.name).toBe('Escena 2');
  expect(JSON.stringify(place)).not.toContain('traidor');
  expect(JSON.stringify(place)).not.toContain('planeó');
});

test('writes the label of a scene as «Escena N»', () => {
  expect(sceneLabel(3)).toBe('Escena 3');
});
