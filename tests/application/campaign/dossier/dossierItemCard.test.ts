import { describe, expect, test } from 'vitest';
import type { ItemSection } from '../../../../src/application/campaign/dossier/dossierEditor';
import {
  itemBadge,
  itemMetas,
  placeUses,
} from '../../../../src/application/campaign/dossier/dossierItemCard';
import { dossierStatus } from '../../../../src/application/campaign/dossier/dossierStatus';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import {
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../../domain/campaign/dossier/dossierFixtures';

const status = (dossier: Dossier) => dossierStatus(dossier);

const itemMeta = <S extends ItemSection>(dossier: Dossier, section: S, item: Dossier[S][number]) =>
  itemMetas({ ...dossier, [section]: [item] }, section)[0];

describe('itemBadge', () => {
  test('an item with nothing pending is complete', () => {
    expect(itemBadge(status(makeLinkedDossier()).items.scenes[0]!)).toEqual({
      state: 'complete',
      icon: '✓',
      text: 'Completa',
    });
  });

  test('a warning alone is a warning', () => {
    expect(itemBadge(status(makeDossier()).items.scenes[0]!)).toMatchObject({
      state: 'warnings',
      text: '1 aviso',
    });
  });

  test('what is missing wins over a warning', () => {
    const dossier = makeDossier({
      scenes: [{ id: id(1), title: '', summary: 'x', placeIds: [], npcIds: [], treasureIds: [] }],
    });
    expect(itemBadge(status(dossier).items.scenes[0]!)).toMatchObject({
      state: 'missing',
      text: 'Falta 1 dato',
    });
  });
});

describe('itemMeta', () => {
  const linked = makeLinkedDossier();

  test('a scene says its places, whether one has a map and how many encounters happen there', () => {
    expect(itemMeta(linked, 'scenes', linked.scenes[0]!)).toBe(
      'Lugar: El pozo · Mapa: sí · Encuentros: 1',
    );
  });

  test('a scene without places says none, no map and no encounters', () => {
    const dossier = makeDossier();
    expect(itemMeta(dossier, 'scenes', dossier.scenes[0]!)).toBe(
      'Lugar: ninguno · Mapa: no · Encuentros: 0',
    );
  });

  test('a scene lists every place, and a place without a name is said so', () => {
    const base = makeDossier();
    const dossier = makeDossier({
      scenes: [{ ...base.scenes[0]!, placeIds: [id(2), id(8)] }],
      places: [
        base.places[0]!,
        { id: id(8), name: '  ', description: '', secret: '', mapId: null },
      ],
      encounters: [{ ...base.encounters[0]!, placeId: id(99) }],
    });
    expect(itemMeta(dossier, 'scenes', dossier.scenes[0]!)).toBe(
      'Lugar: El pozo, sin nombre · Mapa: no · Encuentros: 0',
    );
  });

  test('a place says whether it has a map and where it is used', () => {
    expect(itemMeta(linked, 'places', linked.places[0]!)).toBe(
      'Mapa: sí · Aparece en: Escena 1, Encuentro 1',
    );
  });

  test('a place nothing points at is not used', () => {
    const dossier = makeDossier();
    expect(itemMeta(dossier, 'places', dossier.places[0]!)).toBe('Mapa: no · Sin uso');
  });

  test('an encounter says its place, or none', () => {
    expect(itemMeta(linked, 'encounters', linked.encounters[0]!)).toBe('Lugar: El pozo');
    const dossier = makeDossier();
    expect(itemMeta(dossier, 'encounters', dossier.encounters[0]!)).toBe('Lugar: ninguno');
  });

  test('the others say one short field, or what is missing from it', () => {
    const dossier = makeDossier();
    expect(itemMeta(dossier, 'npcs', dossier.npcs[0]!)).toBe('Capataz');
    expect(itemMeta(dossier, 'treasures', dossier.treasures[0]!)).toBe('Bajo el altar');
    expect(itemMeta(dossier, 'secrets', dossier.secrets[0]!)).toBe('Si la presionan.');
    expect(itemMeta(dossier, 'npcs', { ...dossier.npcs[0]!, role: ' ' })).toBe('Sin papel');
    expect(itemMeta(dossier, 'treasures', { ...dossier.treasures[0]!, where: '' })).toBe(
      'Sin ubicación',
    );
    expect(itemMeta(dossier, 'secrets', { ...dossier.secrets[0]!, revealWhen: '' })).toBe(
      'Sin momento de revelación',
    );
  });

  test('people and treasures say in which scenes they appear', () => {
    const base = makeDossier();
    const [scene] = base.scenes;
    const dossier = makeDossier({
      scenes: [
        { ...scene!, npcIds: [base.npcs[0]!.id] },
        { ...scene!, id: id(7), treasureIds: [base.treasures[0]!.id] },
        { ...scene!, id: id(8), npcIds: [base.npcs[0]!.id] },
      ],
    });
    expect(itemMeta(dossier, 'npcs', dossier.npcs[0]!)).toBe(
      'Capataz · Aparece en: Escena 1, Escena 3',
    );
    expect(itemMeta(dossier, 'treasures', dossier.treasures[0]!)).toBe(
      'Bajo el altar · Aparece en: Escena 2',
    );
  });

  test('a long text is cut at 60 characters and a short one is not', () => {
    const dossier = makeDossier();
    const exact = 'a'.repeat(60);
    expect(itemMeta(dossier, 'npcs', { ...dossier.npcs[0]!, role: exact })).toBe(exact);
    expect(itemMeta(dossier, 'npcs', { ...dossier.npcs[0]!, role: `${exact}b` })).toBe(
      `${'a'.repeat(59)}…`,
    );
  });

  test('line breaks and runs of spaces become one space', () => {
    const dossier = makeDossier();
    expect(itemMeta(dossier, 'npcs', { ...dossier.npcs[0]!, role: 'Un\n\n  capataz' })).toBe(
      'Un capataz',
    );
  });
});

describe('itemMetas', () => {
  test('gives the line of each item of a section, in order', () => {
    const dossier = makeDossier({
      treasures: [
        { id: id(5), name: 'A', where: 'Aquí', notes: '' },
        { id: id(9), name: 'B', where: '', notes: '' },
      ],
    });
    expect(itemMetas(dossier, 'treasures')).toEqual(['Aquí', 'Sin ubicación']);
    expect(itemMetas({ ...dossier, treasures: [] }, 'treasures')).toEqual([]);
  });
});

describe('placeUses', () => {
  const SALA = id(50);
  const dossier = makeDossier({
    places: [
      ...makeDossier().places,
      { id: SALA, name: 'La sala', description: '', secret: '', mapId: null },
    ],
    scenes: [
      { id: id(60), title: 'Uno', summary: '', placeIds: [SALA], npcIds: [], treasureIds: [] },
      {
        id: id(61),
        title: 'Dos',
        summary: '',
        placeIds: [id(2), SALA],
        npcIds: [],
        treasureIds: [],
      },
    ],
    encounters: [
      { ...makeDossier().encounters[0]!, id: id(70), placeId: id(2) },
      { ...makeDossier().encounters[0]!, id: id(71), placeId: SALA },
    ],
  });

  test('lists the scenes and then the encounters that use the place, with their numbers', () => {
    expect(placeUses(dossier, SALA)).toEqual([
      { section: 'scenes', id: id(60), label: 'Escena 1' },
      { section: 'scenes', id: id(61), label: 'Escena 2' },
      { section: 'encounters', id: id(71), label: 'Encuentro 2' },
    ]);
    expect(placeUses(dossier, id(2))).toEqual([
      { section: 'scenes', id: id(61), label: 'Escena 2' },
      { section: 'encounters', id: id(70), label: 'Encuentro 1' },
    ]);
  });

  test('is empty for a place nothing points at', () => {
    expect(placeUses(dossier, id(999))).toEqual([]);
  });
});
