import { describe, expect, test } from 'vitest';
import { namedObjects, namesOf } from '../../../src/server/ai/proposalNames';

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

  test('names those who walk along, and the object they walk to', () => {
    const map = {
      props: [
        { id: 'p1', propId: 'altar', x: 1, y: 1, rotation: 0 as const },
        { id: 'p2', propId: 'gone', x: 2, y: 2, rotation: 0 as const },
      ],
    };
    const args = { tokenId: 't2', near: 'p1', withIds: ['t1'] };
    expect(
      namesOf([...tokens, ...namedObjects(map)], [], [{ id: 'c1', name: 'move_token', args }]),
    ).toStrictEqual({ t1: 'Mara', t2: 'Orco', p1: 'altar' });
    expect(namedObjects(map)[1]).toStrictEqual({ id: 'p2', label: '', characterId: null });
    expect(namedObjects({})).toStrictEqual([]);
  });

  test('is empty when nothing is mentioned', () => {
    expect(namesOf(tokens, [{ kind: 'narration', text: 'x' }], [])).toStrictEqual({});
  });
});
