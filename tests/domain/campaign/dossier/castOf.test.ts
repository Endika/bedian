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
const ISMENA = { name: 'Ismena', portrait: 'gente-alcaldesa' };
const MARGA = { name: 'Marga' };
const dossier = makeDossier({
  npcs: [
    { ...person(31, ' Ismena '), portrait: 'gente-alcaldesa' },
    person(32, 'Marga'),
    person(33, '  '),
  ],
  scenes: [
    scene(41, [id(51)], [id(32), id(31), id(33), id(99)]),
    scene(42, [id(52), id(51)], [id(32)]),
  ],
});

describe('the people of a scene', () => {
  test('are those it names that the dossier still has, by their names and faces, without the nameless', () => {
    expect(castOfScene(dossier, id(41))).toStrictEqual([ISMENA, MARGA]);
    expect(castOfScene(dossier, id(42))).toStrictEqual([MARGA]);
    expect(castOfScene(dossier, id(49))).toStrictEqual([]);
  });
});

describe('the people of a place', () => {
  test('are those of the first scene it holds', () => {
    expect(castOfPlace(dossier, id(51))).toStrictEqual([ISMENA, MARGA]);
    expect(castOfPlace(dossier, id(52))).toStrictEqual([MARGA]);
    expect(castOfPlace(dossier, id(59))).toStrictEqual([]);
  });
});
