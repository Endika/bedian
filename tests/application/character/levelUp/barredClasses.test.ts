import { expect, test } from 'vitest';
import { whyBarred } from '../../../../src/application/character/levelUp/barredClasses';
import type { UnmetPrerequisite } from '../../../../src/domain/character/Advancement';

const lacks = (classId: string, over: Partial<UnmetPrerequisite> = {}): UnmetPrerequisite => ({
  classId,
  match: 'any',
  minimum: 13,
  scores: [{ abilityId: 'wis', score: 12 }],
  ...over,
});
const scores = [
  { abilityId: 'str', score: 8 },
  { abilityId: 'dex', score: 12 },
] as const;
const nameOf = (id: string) => (id === 'wizard' ? 'Maga' : id);

test.each<[string, UnmetPrerequisite[]]>([
  ['Necesitas Sabiduría 13, y tienes 12.', [lacks('x')]],
  ['Necesitas Fuerza 13 o Destreza 13, y tienes 8 y 12.', [lacks('x', { scores })]],
  ['Necesitas Fuerza 13 y Destreza 13, y tienes 8 y 12.', [lacks('x', { match: 'all', scores })]],
  ['Para sumar otra clase a Maga necesitas Sabiduría 13, y tienes 12.', [lacks('wizard')]],
  [
    'Necesitas Sabiduría 13, y tienes 12. Para sumar otra clase a Maga necesitas Sabiduría 13, y tienes 12.',
    [lacks('x'), lacks('wizard')],
  ],
])('%s', (told, unmet) => {
  expect(whyBarred({ classId: 'x', unmet }, nameOf)).toBe(told);
});
