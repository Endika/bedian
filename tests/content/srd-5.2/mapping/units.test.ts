import { expect, it } from 'vitest';
import { feetToMeters, poundsToKilograms } from '../../../../src/content/srd-5.2/mapping/units';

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
