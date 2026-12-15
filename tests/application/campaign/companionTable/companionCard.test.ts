import { expect, test } from 'vitest';
import { companionCard } from '../../../../src/application/campaign/companionTable/companionCard';
import { profile } from '../../character/wizard/wizardHarness';
import { makeCompanion } from '../companion/companionFixtures';

test('reads the sheet and the personality of a drafted companion', () => {
  const card = companionCard(makeCompanion(), profile);
  expect(card.name).toBe('Brunilda');
  expect(card.line).toBe('Clériga · Enana · Acólita');
  expect(card.level).toBe(3);
  expect(card.maxHitPoints).toBeGreaterThan(0);
  expect(card.armorClass).toBeGreaterThan(0);
  expect(card.abilities).toHaveLength(6);
  expect(card.personality.map(({ label }) => label)).toStrictEqual([
    'Rasgos',
    'Ideales',
    'Vínculos',
    'Defectos',
    'Miedos',
    'Con el grupo',
  ]);
  expect(card.personality[4]?.text).toBe('El mar abierto.');
});
