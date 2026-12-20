import { describe, expect, test } from 'vitest';
import {
  areaCoverText,
  areaHiddenText,
  areaPlacedText,
  areaReachLabel,
  areaStartMessage,
  areaStepText,
  areaTickedText,
  cellText,
} from '../../../src/application/combat/areaTexts';

describe('the words of an area', () => {
  test('count cells and creatures in the singular and the plural', () => {
    expect(areaCoverText(1)).toBe('La zona cubre 1 casilla.');
    expect(areaCoverText(2)).toBe('La zona cubre 2 casillas.');
    expect(areaTickedText(1)).toBe('Marcada 1 criatura de la zona.');
    expect(areaTickedText(3)).toBe('Marcadas 3 criaturas de la zona.');
  });

  test('name the hidden creatures', () => {
    expect(areaHiddenText(['Ogro'])).toBe('En la zona hay una criatura oculta: Ogro.');
    expect(areaHiddenText(['Ogro', 'Sombra'])).toBe(
      'En la zona hay criaturas ocultas: Ogro, Sombra.',
    );
  });

  test('say where the area is, counting from one', () => {
    expect(cellText({ x: 0, y: 2 })).toBe('columna 1, fila 3');
    expect(areaPlacedText('cube', { x: 0, y: 2 }, null)).toBe('Cubo en columna 1, fila 3.');
    expect(areaPlacedText('line', { x: 0, y: 2 }, { x: 4, y: 2 })).toBe(
      'Línea desde columna 1, fila 3 hacia columna 5, fila 3.',
    );
  });

  test('say what to choose at each step, and how', () => {
    expect(areaStepText('origin', false)).toBe('Elige la casilla del centro de la zona');
    expect(areaStepText('origin', true)).toBe('Elige la casilla de la que sale la zona');
    expect(areaStepText('aim', true)).toBe('Elige hacia dónde apunta la zona');
    expect(areaStartMessage('aim', true)).toMatch(/^Elige hacia dónde apunta la zona\. Pulsa/);
  });

  test('ask the reach in the unit of the table', () => {
    expect(areaReachLabel('m')).toBe('Alcance de la zona (en metros)');
    expect(areaReachLabel('ft')).toBe('Alcance de la zona (en pies)');
  });
});
