import { describe, expect, test } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import { joinParty, newcomersOf } from '../../../src/application/table/newcomers';

const character = (id: string, principal = true) => ({ id, name: id, principal });
const seats = [
  { isMe: false, characters: [character('runa')] },
  { isMe: true, characters: [character('odei'), character('spare', false)] },
  { isMe: false, characters: [character('perico')] },
  { isMe: false, characters: [] },
];
const runa = { side: 'party', characterId: 'runa' } as const;

describe('who took a seat and is not beside the party', () => {
  test('is the own main character for a player, and anybody for who made the table', () => {
    expect(newcomersOf(seats, [runa], false, false)).toStrictEqual(['odei']);
    expect(newcomersOf(seats, [runa], true, false)).toStrictEqual(['odei', 'perico']);
  });

  test('is nobody once they stand there', () => {
    const odei = { side: 'party', characterId: 'odei' } as const;
    expect(newcomersOf(seats, [runa, odei], false, false)).toStrictEqual([]);
  });

  test('is nobody where no party stands, until the story has begun', () => {
    const others = [
      { side: 'party', characterId: null },
      { side: 'neutral', characterId: 'runa' },
    ] as const;
    expect(newcomersOf(seats, others, true, false)).toStrictEqual([]);
    expect(newcomersOf(seats, [], true, false)).toStrictEqual([]);
    expect(newcomersOf(seats, others, true, true)).toStrictEqual(['runa', 'odei', 'perico']);
    expect(newcomersOf(seats, [], false, true)).toStrictEqual(['odei']);
  });
});

describe('joining the party', () => {
  function gateway(answers: string[], seen = true) {
    const calls: unknown[] = [];
    let version = 6;
    const board = {
      async viewAs(request: unknown) {
        calls.push(request);
        version += 1;
        return seen ? { ok: true, value: { version } } : { ok: false, error: 'not_found' };
      },
      async gather(boardId: string, sent: number) {
        calls.push([boardId, sent]);
        const error = answers.shift();
        return error === undefined ? { ok: true } : { ok: false, error };
      },
    } as unknown as BoardGateway;
    return { board, calls };
  }
  const look = { boardId: 'b', viewer: 'party' };

  test('asks at the version the board has', async () => {
    const { board, calls } = gateway([]);
    await joinParty(board, 'b');
    expect(calls).toStrictEqual([look, ['b', 7]]);
  });

  test('tries again while the board moves on, three times at most', async () => {
    const once = gateway(['stale_version']);
    await joinParty(once.board, 'b');
    expect(once.calls).toStrictEqual([look, ['b', 7], look, ['b', 8]]);
    const always = gateway(Array(9).fill('stale_version'));
    await joinParty(always.board, 'b');
    expect(always.calls).toHaveLength(6);
  });

  test('gives up on any other answer and on a board that cannot be read', async () => {
    const nobody = gateway(['nobody_to_gather']);
    await joinParty(nobody.board, 'b');
    expect(nobody.calls).toHaveLength(2);
    const unseen = gateway([], false);
    await joinParty(unseen.board, 'b');
    expect(unseen.calls).toStrictEqual([look]);
  });
});
