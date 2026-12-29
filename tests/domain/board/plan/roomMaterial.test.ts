import { describe, expect, test } from 'vitest';
import { MATERIALS, RULE_OF_MATERIAL } from '../../../../src/domain/board/GridMap';
import {
  materialForRoomName,
  PLAN_MATERIALS,
} from '../../../../src/domain/board/plan/roomMaterial';

describe('the materials of a room', () => {
  test('are materials of the floor that can be walked through whole: no deep water and no lava', () => {
    for (const material of PLAN_MATERIALS) expect(MATERIALS).toContain(material);
    expect(PLAN_MATERIALS).not.toContain('deep');
    expect(PLAN_MATERIALS).not.toContain('lava');
    expect(PLAN_MATERIALS).not.toContain('chasm');
    for (const material of PLAN_MATERIALS) {
      expect(['normal', 'difficult']).toContain(RULE_OF_MATERIAL[material]);
    }
    expect(PLAN_MATERIALS).toHaveLength(12);
  });
});

describe('materialForRoomName', () => {
  test.each([
    ['Cueva del oso', 'cave'],
    ['La gruta', 'cave'],
    ['Mina abandonada', 'cave'],
    ['Túnel del contrabandista', 'cave'],
    ['Ciénaga de las ranas', 'mud'],
    ['Pantano negro', 'mud'],
    ['Cripta del pantano', 'stone'],
    ['Pantano de la cripta', 'mud'],
    ['Glaciar azul', 'ice'],
    ['Lago helado', 'shallow'],
    ['Hielo del lago', 'ice'],
    ['Paso nevado', 'snow'],
    ['Lago de la luna', 'shallow'],
    ['Vado del río', 'shallow'],
    ['Orilla del río', 'dirt'],
    ['Riberas del norte', 'dirt'],
    ['Bosque viejo', 'grass'],
    ['Claro del bosque', 'grass'],
    ['Jardín de la torre', 'grass'],
    ['Playa de los náufragos', 'sand'],
    ['Duna roja', 'sand'],
    ['Sala del trono', 'carpet'],
    ['Alcoba', 'carpet'],
    ['Taberna del Gallo', 'wood'],
    ['Cabaña del leñador', 'wood'],
    ['Camarote del capitán', 'wood'],
    ['Plaza mayor', 'cobble'],
    ['Muelle', 'cobble'],
    ['Camino de tierra', 'dirt'],
    ['Corral', 'dirt'],
    ['Calabozo', 'stone'],
    ['Cripta', 'stone'],
    ['Torre del mago', 'stone'],
    ['Las cuevas', 'cave'],
    ['Los bosques', 'grass'],
    ['Jardines colgantes', 'grass'],
    ['Mazmorras', 'stone'],
    ['Tuneles', 'cave'],
    ['Más allá del río', 'shallow'],
    ['Taberna   del  lago', 'wood'],
    ['Lago, de la taberna', 'shallow'],
    ['Taberna del lago', 'wood'],
    ['Lago de la taberna', 'shallow'],
    ['Cripta de la cueva', 'stone'],
  ])('%s is %s', (name, material) => {
    expect(materialForRoomName(name)).toBe(material);
  });

  test('is null when the name says nothing, and does not match inside other words', () => {
    for (const name of [
      'Entrada',
      'Pasillo',
      'Musgo',
      'Cuevano',
      'Sala del altar',
      '',
      'Aposentador',
      'Riomar',
    ]) {
      expect(materialForRoomName(name), name).toBeNull();
    }
  });

  test('every material it gives is one a room may have, and every one of them is reachable', () => {
    const names = [
      'cueva',
      'cienaga',
      'hielo',
      'nieve',
      'lago',
      'bosque',
      'playa',
      'trono',
      'taberna',
      'plaza',
      'camino',
      'cripta',
    ];
    const found = names.map((name) => materialForRoomName(name));
    expect(new Set(found)).toStrictEqual(new Set(PLAN_MATERIALS));
  });
});
