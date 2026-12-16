import { describe, expect, test } from 'vitest';
import {
  cleanedNotice,
  linkedNotice,
  monsterResultsText,
  openedCleanedNotice,
  removePlaceQuestion,
  skippedNotice,
} from '../../../../src/application/campaign/dossier/linkMessages';
import { id, makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

describe('linkedNotice', () => {
  test('says nothing when nothing was linked', () => {
    expect(linkedNotice([])).toBeNull();
  });

  test('counts only the paths of encounters', () => {
    expect(linkedNotice(['scenes[0].placeIds'])).toBeNull();
    expect(linkedNotice(['scenes[0].placeIds', 'encounters[1].placeId'])).toBe(
      'Hemos enlazado 1 encuentro con su lugar o sus enemigos a partir del texto. Revisa y guarda.',
    );
  });

  test('counts the encounters, not the links', () => {
    expect(linkedNotice(['encounters[0].placeId', 'encounters[0].foeList'])).toBe(
      'Hemos enlazado 1 encuentro con su lugar o sus enemigos a partir del texto. Revisa y guarda.',
    );
    expect(
      linkedNotice(['encounters[0].placeId', 'encounters[0].foeList', 'encounters[3].foeList']),
    ).toBe(
      'Hemos enlazado 2 encuentros con sus lugares y enemigos a partir del texto. Revisa y guarda.',
    );
  });
});

describe('skippedNotice', () => {
  test('says nothing when linking was not skipped', () => {
    expect(skippedNotice(null)).toBeNull();
  });

  test('says why, and that it can be done by hand', () => {
    expect(skippedNotice('too_big')).toBe(
      'No hemos enlazado los encuentros a partir del texto porque el dosier pasaría de 24 KB. Puedes enlazarlos a mano.',
    );
    expect(skippedNotice('invalid')).toContain('algún dato fuera de los límites');
    expect(skippedNotice('invalid')).toContain('puedes enlazarlos a mano');
  });
});

describe('cleanedNotice', () => {
  const dossier = makeDossier({
    encounters: [
      { ...makeDossier().encounters[0]!, title: 'Ratas' },
      { ...makeDossier().encounters[0]!, id: id(8), title: ' ' },
    ],
    scenes: [{ id: id(9), title: 'La entrada', summary: '', placeIds: [] }],
  });

  test('says nothing when nothing was dropped', () => {
    expect(cleanedNotice(dossier, [])).toBeNull();
  });

  test('says where one link was', () => {
    expect(cleanedNotice(dossier, ['encounters[0].placeId'])).toBe(
      'Se ha quitado 1 enlace a un lugar que ya no existe (encuentro «Ratas»).',
    );
  });

  test('counts every link and names each encounter or scene once, by title or by number', () => {
    expect(
      cleanedNotice(dossier, [
        'scenes[0].placeIds[0]',
        'scenes[0].placeIds[1]',
        'encounters[1].placeId',
      ]),
    ).toBe(
      'Se han quitado 3 enlaces a lugares que ya no existen (escena «La entrada»; encuentro 2).',
    );
  });
});

describe('removePlaceQuestion', () => {
  test('says how many encounters and scenes point at the place', () => {
    expect(removePlaceQuestion({ name: 'El pozo', encounters: 2, scenes: 1 })).toBe(
      'El lugar «El pozo» está enlazado con 2 encuentros y 1 escena. Si lo quitas, se quedan sin ese lugar; sus textos no cambian. ¿Quitarlo?',
    );
  });

  test('names only what is there, in the singular, and a place without name', () => {
    expect(removePlaceQuestion({ name: '', encounters: 1, scenes: 0 })).toBe(
      'Este lugar está enlazado con 1 encuentro. Si lo quitas, se quedan sin ese lugar; sus textos no cambian. ¿Quitarlo?',
    );
    expect(removePlaceQuestion({ name: 'A', encounters: 0, scenes: 3 })).toContain(
      'con 3 escenas.',
    );
  });
});

describe('monsterResultsText', () => {
  test('says none, how many, or that the list was cut', () => {
    expect(monsterResultsText(0, 0)).toBe('Ningún monstruo se llama así.');
    expect(monsterResultsText(1, 1)).toBe('1 resultado.');
    expect(monsterResultsText(5, 5)).toBe('5 resultados.');
    expect(monsterResultsText(40, 41)).toBe('Mostrando 40 de 41: escribe más para acotar.');
  });
});

describe('openedCleanedNotice', () => {
  const dossier = makeDossier();

  test('says nothing when nothing was dropped', () => {
    expect(openedCleanedNotice(dossier, [])).toBeNull();
  });

  test('says what went and that the change is saved with the next one', () => {
    expect(openedCleanedNotice(dossier, ['encounters[0].placeId'])).toBe(
      'Se ha quitado 1 enlace a un lugar que ya no existe (encuentro «Ratas»). Se guardará con tu próximo cambio.',
    );
  });
});
