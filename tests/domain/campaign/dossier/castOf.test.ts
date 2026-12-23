import { describe, expect, test } from 'vitest';
import { castOfPlace, castOfScene } from '../../../../src/domain/campaign/dossier/castOf';
import { id, makeDossier } from './dossierFixtures';

const base = makeDossier();
const person = (n: number, name: string) => ({ ...base.npcs[0]!, id: id(n), name });
const scene = (n: number, placeIds: string[], npcIds: string[]) => ({
  ...base.scenes[0]!,
  id: id(n),
  placeIds,
  npcIds,
});
const dossier = makeDossier({
  npcs: [person(31, ' Ismena '), person(32, 'Marga'), person(33, '  ')],
  scenes: [
    scene(41, [id(51)], [id(32), id(31), id(33), id(99)]),
    scene(42, [id(52), id(51)], [id(32)]),
  ],
});

describe('the people of a scene', () => {
  test('are those it names that the dossier still has, by their names, without the nameless', () => {
    expect(castOfScene(dossier, id(41))).toStrictEqual(['Ismena', 'Marga']);
    expect(castOfScene(dossier, id(42))).toStrictEqual(['Marga']);
    expect(castOfScene(dossier, id(49))).toStrictEqual([]);
  });
});

describe('the people of a place', () => {
  test('are those of the first scene it holds', () => {
    expect(castOfPlace(dossier, id(51))).toStrictEqual(['Ismena', 'Marga']);
    expect(castOfPlace(dossier, id(52))).toStrictEqual(['Marga']);
    expect(castOfPlace(dossier, id(59))).toStrictEqual([]);
  });
});
