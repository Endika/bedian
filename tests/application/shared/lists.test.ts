import { expect, test } from 'vitest';
import { andList, orList } from '../../../src/application/shared/lists';

test.each([
  [[], '', ''],
  [['Ana'], 'Ana', 'Ana'],
  [['Ana', 'Bea'], 'Ana y Bea', 'Ana o Bea'],
  [['Ana', 'Bea', 'Cris'], 'Ana, Bea y Cris', 'Ana, Bea o Cris'],
  [['Atletismo', 'Intimidación'], 'Atletismo e Intimidación', 'Atletismo o Intimidación'],
  [['Arcano', 'Historia'], 'Arcano e Historia', 'Arcano o Historia'],
  [['Ana', 'Íñigo'], 'Ana e Íñigo', 'Ana o Íñigo'],
  [['Toro', 'Híades'], 'Toro e Híades', 'Toro o Híades'],
  [['Ana', 'Óscar'], 'Ana y Óscar', 'Ana u Óscar'],
  [['Agua', 'hielo'], 'Agua y hielo', 'Agua o hielo'],
  [['Isla', 'Mina'], 'Isla y Mina', 'Isla o Mina'],
  [['Elfo', 'Orco'], 'Elfo y Orco', 'Elfo u Orco'],
  [['Mapa', 'hoja'], 'Mapa y hoja', 'Mapa u hoja'],
  [['Oso', 'Lobo'], 'Oso y Lobo', 'Oso o Lobo'],
] as const)('%j reads as «%s» and as «%s»', (names, all, any) => {
  expect(andList(names)).toBe(all);
  expect(orList(names)).toBe(any);
});
