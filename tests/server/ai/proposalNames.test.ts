import { describe, expect, test } from 'vitest';
import { namesOf } from '../../../src/server/ai/proposalNames';

const tokens = [
  { id: 't1', label: 'Mara', characterId: 'mara' },
  { id: 't2', label: 'Orco', characterId: null },
  { id: 't3', label: 'Sombra', characterId: null },
];

describe('namesOf', () => {
  test('names whoever speaks and whoever is moved, and nobody else', () => {
    expect(
      namesOf(
        tokens,
        [
          { kind: 'narration', text: 'x' },
          { kind: 'speech', speakerId: 't1', text: 'y' },
        ],
        [{ id: 'c1', name: 'move_token', args: { tokenId: 't2', x: 1, y: 1 } }],
      ),
    ).toStrictEqual({ t1: 'Mara', t2: 'Orco' });
  });

  test('is empty when nothing is mentioned', () => {
    expect(namesOf(tokens, [{ kind: 'narration', text: 'x' }], [])).toStrictEqual({});
  });
});
