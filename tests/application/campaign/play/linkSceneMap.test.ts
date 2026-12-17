import { expect, test } from 'vitest';
import {
  linkSceneMap,
  withImprovisedScene,
} from '../../../../src/application/campaign/play/linkSceneMap';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const withPlace = () =>
  makeDossier({
    scenes: [{ id: id(1), title: 'La entrada', summary: '', placeIds: [id(2)] }],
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

test('gives a scene with no place one named after it, with the map', () => {
  const before = makeDossier();
  const after = linkSceneMap(before, id(1), id(30), id(90));
  expect(after.places.at(-1)).toStrictEqual({
    id: id(30),
    name: 'La entrada',
    description: '',
    secret: '',
    mapId: id(90),
  });
  expect(after.scenes[0]?.placeIds).toStrictEqual([id(30)]);
  expect(after.places).toHaveLength(before.places.length + 1);
});

test('adds the new place only to its own scene', () => {
  const second = { id: id(11), title: 'Otra', summary: '', placeIds: [] };
  const before = makeDossier({
    scenes: [{ id: id(1), title: 'La entrada', summary: '', placeIds: [] }, second],
  });
  expect(linkSceneMap(before, id(1), id(30), id(90)).scenes[1]).toStrictEqual(second);
});

test('does nothing for a scene that is not there', () => {
  const before = makeDossier();
  expect(linkSceneMap(before, id(55), id(30), id(90))).toBe(before);
});

test('makes up a scene with a place of the same name, at the end, with the map if there is one', () => {
  const before = makeDossier();
  const after = withImprovisedScene(before, {
    sceneId: id(40),
    placeId: id(41),
    name: 'Batalla del puente',
    mapId: id(90),
  });
  expect(after.scenes.at(-1)).toStrictEqual({
    id: id(40),
    title: 'Batalla del puente',
    summary: '',
    placeIds: [id(41)],
  });
  expect(after.places.at(-1)).toStrictEqual({
    id: id(41),
    name: 'Batalla del puente',
    description: '',
    secret: '',
    mapId: id(90),
  });
  expect(after.scenes).toHaveLength(before.scenes.length + 1);
  expect(after.places).toHaveLength(before.places.length + 1);
  expect(
    withImprovisedScene(before, {
      sceneId: id(40),
      placeId: id(41),
      name: 'X',
      mapId: null,
    }).places.at(-1)?.mapId,
  ).toBeNull();
});
