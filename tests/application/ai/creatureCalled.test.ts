import { expect, test } from 'vitest';
import { creatureCalled } from '../../../src/application/ai/creatureCalled';
import type { Monster } from '../../../src/domain/rules/RuleProfile';

const monster = (id: string, name: string, languageIds: string[]) =>
  ({
    id,
    name,
    sizes: ['medium'],
    languages: { languageIds, description: '' },
  }) as unknown as Monster;
const MONSTERS = [
  monster('bandit', 'Bandido', ['common']),
  monster('gray-ooze', 'Cieno Áureo', []),
];

test.each(['Bandido', ' bandido ', 'BANDIDO', 'bandit'])('«%s» is the bandit', (called) => {
  expect(creatureCalled(MONSTERS, called)).toStrictEqual({
    id: 'bandit',
    sizes: ['medium'],
    speaks: true,
  });
});

test('accents do not matter, and one with no language does not speak', () => {
  expect(creatureCalled(MONSTERS, 'cieno aureo')).toMatchObject({ id: 'gray-ooze', speaks: false });
});

test('a name the rules lack is nobody', () => {
  expect(creatureCalled(MONSTERS, 'Trasno')).toBeNull();
});
