import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import {
  isCompanionToken,
  playRound,
  type TableCompanion,
  tableCompanions,
} from '../../../../src/application/campaign/companionTable/companionRound';
import type { BoardToken } from '../../../../src/domain/board/BoardToken';
import { createFakeGm } from '../../../fakes/fakeGm';

type SeatSpec = Partial<Seat> & {
  characterId?: string | null;
  characterName?: string;
};

const seat = ({
  characterId = 'c1',
  characterName = 'Brunilda',
  ...rest
}: SeatSpec = {}): Seat => ({
  id: 's',
  controller: 'ai',
  position: 1,
  userId: null,
  displayName: null,
  characters:
    characterId === null ? [] : [{ id: characterId, name: characterName, principal: true }],
  isMe: false,
  ...rest,
});

const A: TableCompanion = { id: 'a', name: 'Ada' };
const B: TableCompanion = { id: 'b', name: 'Bruno' };
const TABLE = { campaignId: 'camp', boardId: 'board' };

describe('tableCompanions', () => {
  test('are the AI seats with a character, in the order of the seats', () => {
    const seats = [
      seat({ id: '3', position: 3, characterId: 'z', characterName: 'Zoe' }),
      seat({ id: '2', position: 2, characterId: null }),
      seat({ id: '4', position: 4, controller: 'player', characterId: 'p' }),
      seat({ id: '1', position: 1, characterId: 'a', characterName: 'Ada' }),
    ];
    expect(tableCompanions(seats)).toStrictEqual([
      { id: 'a', name: 'Ada' },
      { id: 'z', name: 'Zoe' },
    ]);
  });

  test('the companion is the principal character of its seat', () => {
    const both = seat({
      characters: [
        { id: 'x', name: 'Extra', principal: false },
        { id: 'a', name: 'Ada', principal: true },
      ],
    });
    expect(tableCompanions([both])).toStrictEqual([{ id: 'a', name: 'Ada' }]);
    expect(
      tableCompanions([seat({ characters: [{ id: 'x', name: 'Extra', principal: false }] })]),
    ).toStrictEqual([]);
  });
});

describe('playRound', () => {
  const hooks = (stopped: () => boolean = () => false) => {
    const events: string[] = [];
    return {
      events,
      hooks: {
        stopped,
        started: (companion: TableCompanion) => events.push(`start ${companion.name}`),
        played: (companion: TableCompanion) => events.push(`played ${companion.name}`),
      },
    };
  };

  test('plays each companion once, in order, the next only after the one before answered', async () => {
    const gm = createFakeGm();
    const { events, hooks: listener } = hooks();
    const end = await playRound(gm, TABLE, [A, B], listener);
    expect(end).toStrictEqual({ kind: 'done', played: 2 });
    expect(events).toStrictEqual(['start Ada', 'played Ada', 'start Bruno', 'played Bruno']);
    expect(gm.companionRequests).toStrictEqual([
      { ...TABLE, companionId: 'a' },
      { ...TABLE, companionId: 'b' },
    ]);
  });

  test('a failure carries the spend cap the server named', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget', scope: 'daily' }]);
    const { hooks: listener } = hooks();
    expect(await playRound(gm, TABLE, [A], listener)).toMatchObject({
      kind: 'failed',
      scope: 'daily',
    });
  });

  test('ends at the first failure and does not ask the rest', async () => {
    const gm = createFakeGm([], [{ ok: false, error: 'out_of_budget' }]);
    const { events, hooks: listener } = hooks();
    expect(await playRound(gm, TABLE, [A, B], listener)).toStrictEqual({
      kind: 'failed',
      played: 0,
      companion: A,
      error: 'out_of_budget',
    });
    expect(events).toStrictEqual(['start Ada']);
    expect(gm.companionRequests).toHaveLength(1);
  });

  test('counts the turns played before a failure', async () => {
    const gm = createFakeGm(
      [],
      [
        {
          ok: true,
          value: {
            actor: 'ia',
            steps: 1,
            stop: 'done',
            blocks: [],
            refused: false,
            spoke: [],
            tools: [],
          },
        },
        { ok: false, error: 'timeout' },
      ],
    );
    const end = await playRound(gm, TABLE, [A, B], hooks().hooks);
    expect(end).toMatchObject({ kind: 'failed', played: 1, companion: B, error: 'timeout' });
  });

  test('plays no more once it is stopped', async () => {
    const gm = createFakeGm();
    let asked = 0;
    const { hooks: listener } = hooks(() => asked++ >= 1);
    expect(await playRound(gm, TABLE, [A, B], listener)).toStrictEqual({
      kind: 'stopped',
      played: 1,
    });
    expect(gm.companionRequests.map(({ companionId }) => companionId)).toStrictEqual(['a']);
  });

  test('a round of nobody is done at once', async () => {
    const gm = createFakeGm();
    expect(await playRound(gm, TABLE, [], hooks().hooks)).toStrictEqual({
      kind: 'done',
      played: 0,
    });
  });
});

describe('isCompanionToken', () => {
  const token = (characterId: string | null) => ({ characterId }) as BoardToken;

  test('is the token of the character of an AI seat', () => {
    const seats = [seat({ characterId: 'a' }), seat({ controller: 'player', characterId: 'p' })];
    expect(isCompanionToken(seats, token('a'))).toBe(true);
    expect(isCompanionToken(seats, token('p'))).toBe(false);
    expect(isCompanionToken(seats, token(null))).toBe(false);
  });

  test("a token with no character is nobody's even beside an AI seat with none", () => {
    expect(isCompanionToken([seat({ characterId: null })], token(null))).toBe(false);
  });
});
