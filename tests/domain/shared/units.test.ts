import { expect, it } from 'vitest';
import {
  feetToMeters,
  formatDecimal,
  metersToFeet,
  milesToKilometers,
  poundsToKilograms,
} from '../../../src/domain/shared/units';

it('converts feet to metres at 5 ft = 1.5 m', () => {
  expect(feetToMeters(5)).toBe(1.5);
  expect(feetToMeters(30)).toBe(9);
  expect(feetToMeters(35)).toBe(10.5);
  expect(feetToMeters(25)).toBe(7.5);
  expect(feetToMeters(0)).toBe(0);
});

it('converts pounds to kilograms at 1 lb = 0.5 kg', () => {
  expect(poundsToKilograms(3)).toBe(1.5);
  expect(poundsToKilograms(0.25)).toBe(0.125);
  expect(poundsToKilograms(55)).toBe(27.5);
});

it('converts miles to kilometres at 1 mile = 1.5 km', () => {
  expect(milesToKilometers(1)).toBe(1.5);
  expect(milesToKilometers(4)).toBe(6);
  expect(milesToKilometers(0)).toBe(0);
});

it('writes decimals with a comma', () => {
  expect(formatDecimal(4.5)).toBe('4,5');
  expect(formatDecimal(1.5)).toBe('1,5');
  expect(formatDecimal(18)).toBe('18');
  expect(formatDecimal(0.25)).toBe('0,25');
});

it('converts metres to the nearest five feet', () => {
  expect(metersToFeet(1.5)).toBe(5);
  expect(metersToFeet(9)).toBe(30);
  expect(metersToFeet(0)).toBe(0);
  expect(metersToFeet(2.2)).toBe(5);
  expect(metersToFeet(2.3)).toBe(10);
});
