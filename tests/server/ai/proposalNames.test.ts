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

  test('names the targets of an attack or a save and the creatures that join a combat', () => {
    expect(
      namesOf(tokens, [], [{ id: 'c1', name: 'attack', args: { tokenId: 't2', targetId: 't1' } }]),
    ).toStrictEqual({ t1: 'Mara', t2: 'Orco' });
    expect(
      namesOf(
        tokens,
        [],
        [
          { id: 'c1', name: 'force_save', args: { tokenId: 't2', targetIds: ['t1', 't3'] } },
          { id: 'c2', name: 'start_combat', args: { tokenIds: ['t1'], surprised: ['t3'] } },
        ],
      ),
    ).toStrictEqual({ t1: 'Mara', t2: 'Orco', t3: 'Sombra' });
  });

  test('names the token a move goes beside too', () => {
    expect(
      namesOf(tokens, [], [{ id: 'c1', name: 'move_token', args: { tokenId: 't1', near: 't3' } }]),
    ).toStrictEqual({ t1: 'Mara', t3: 'Sombra' });
  });

  test('names, by its character, who is given something', () => {
    expect(
      namesOf(tokens, [], [{ id: 'c1', name: 'give_homebrew', args: { characterId: 'mara' } }]),
    ).toStrictEqual({ mara: 'Mara' });
  });

  test('leaves out an id that is no token, and an argument that is not an id', () => {
    expect(
      namesOf(
        tokens,
        [{ kind: 'speech', speakerId: 'zz', text: 'y' }],
        [
          { id: 'c1', name: 'move_token', args: { tokenId: 't3' } },
          { id: 'c2', name: 'start_combat', args: { tokenId: 5 } },
          { id: 'c4', name: 'give_homebrew', args: { characterId: '' } },
          { id: 'c3', name: 'request_roll', args: { dice: '1d20' } },
        ],
      ),
    ).toStrictEqual({ t3: 'Sombra' });
  });

  test('is empty when nothing is mentioned', () => {
    expect(namesOf(tokens, [{ kind: 'narration', text: 'x' }], [])).toStrictEqual({});
  });
});
