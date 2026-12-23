import { describe, expect, test } from 'vitest';
import { peopleToPlace } from '../../../../src/domain/board/encounter/peopleToPlace';
import { MAX_LABEL_LENGTH } from '../../../../src/domain/board/GridMap';

describe('the people a board still lacks', () => {
  test('are those with no token of their name, each as a person of medium size', () => {
    expect(peopleToPlace(['Ismena', 'Marga'], [{ label: 'Marga' }])).toStrictEqual([
      { label: 'Ismena', name: 'Ismena', monsterId: null, category: 'medium' },
    ]);
  });

  test('have their name cut where the label would be too long', () => {
    const name = 'ñ'.repeat(MAX_LABEL_LENGTH + 1);
    const label = 'ñ'.repeat(MAX_LABEL_LENGTH);
    expect(peopleToPlace([name], [])).toMatchObject([{ label, name }]);
    expect(peopleToPlace([name], [{ label }])).toStrictEqual([]);
  });
});
