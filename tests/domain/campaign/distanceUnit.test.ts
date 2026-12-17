import { describe, expect, test } from 'vitest';
import {
  DEFAULT_DISTANCE_UNIT,
  DISTANCE_UNITS,
  distanceAmount,
  distanceFieldValue,
  distanceRangeMessage,
  distanceStep,
  distanceText,
  distanceUnitName,
  distanceUnitWord,
  parseDistance,
} from '../../../src/domain/campaign/distanceUnit';

describe('the units', () => {
  test('are metres and feet, and metres are the default', () => {
    expect(DISTANCE_UNITS).toStrictEqual(['m', 'ft']);
    expect(DEFAULT_DISTANCE_UNIT).toBe('m');
  });

  test('have a word, a name and a step', () => {
    expect([distanceUnitWord('m'), distanceUnitWord('ft')]).toStrictEqual(['m', 'pies']);
    expect([distanceUnitName('m'), distanceUnitName('ft')]).toStrictEqual(['metros', 'pies']);
    expect([distanceStep('m'), distanceStep('ft')]).toStrictEqual([1.5, 5]);
  });
});

describe('showing a distance kept in feet', () => {
  test.each([
    [5, '1,5 m', '1,5', '1.5', '5 pies'],
    [30, '9 m', '9', '9', '30 pies'],
    [0, '0 m', '0', '0', '0 pies'],
    [35, '10,5 m', '10,5', '10.5', '35 pies'],
  ])('%i ft', (feet, text, amount, field, inFeet) => {
    expect(distanceText(feet, 'm')).toBe(text);
    expect(distanceAmount(feet, 'm')).toBe(amount);
    expect(distanceFieldValue(feet, 'm')).toBe(field);
    expect(distanceText(feet, 'ft')).toBe(inFeet);
    expect(distanceAmount(feet, 'ft')).toBe(String(feet));
    expect(distanceFieldValue(feet, 'ft')).toBe(String(feet));
  });
});

describe('reading what a person typed', () => {
  test.each([
    ['1,5', 5],
    ['1.5', 5],
    ['9', 30],
    ['0', 0],
    ['10,5', 35],
    ['3.0', 10],
    ['150', 500],
  ])('%s m is %i ft', (text, feet) => {
    expect(parseDistance(text, 'm')).toBe(feet);
  });

  test.each([
    '2',
    '1,4',
    '1,55',
    '1,',
    ',5',
    '',
    ' 1,5',
    '1,5 ',
    'a',
    '-1,5',
    '1e1',
    '1;5',
    '1,5,0',
  ])('refuses %j in metres', (text) => {
    expect(parseDistance(text, 'm')).toBeNull();
  });

  test.each([
    ['30', 30],
    ['0', 0],
    ['7', 7],
  ])('%s ft is %i ft', (text, feet) => {
    expect(parseDistance(text, 'ft')).toBe(feet);
  });

  test.each(['1,5', '1.5', '', ' 5', '5 ', '-5', 'x5', '5x'])('refuses %j in feet', (text) => {
    expect(parseDistance(text, 'ft')).toBeNull();
  });
});

describe('refusing a distance', () => {
  test('says the range in the unit of the field', () => {
    expect(distanceRangeMessage(0, 1000, 'm')).toBe('Un múltiplo de 1,5 m de 0 a 300 m.');
    expect(distanceRangeMessage(0, 1000, 'ft')).toBe('Un número entero de 0 a 1000 pies.');
  });
});
