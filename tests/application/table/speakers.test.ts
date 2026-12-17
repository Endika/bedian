import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import type { GameActor } from '../../../src/application/gamelog/GameEvent';
import {
  createSpeakers,
  SPEAKER_COLOURS,
  type TokenVoice,
} from '../../../src/application/table/speakers';

const seat = (
  id: string,
  position: number,
  userId: string | null,
  characters: readonly string[] = [`c-${id}`],
): Seat => ({
  id,
  controller: userId === null ? 'ai' : 'player',
  position,
  userId,
  displayName: null,
  characters: characters.map((characterId) => ({
    id: characterId,
    name: characterId,
    principal: true,
  })),
  isMe: false,
});

const token = (id: string, over: Partial<TokenVoice> = {}): TokenVoice => ({
  id,
  side: 'party',
  ownerId: null,
  characterId: null,
  ...over,
});

const ana = seat('s1', 1, 'ana');
const bea = seat('s2', 2, 'bea');
const gato = seat('s3', 3, null);
const table = (viewerId = 'ana', tokens: readonly TokenVoice[] = []) =>
  createSpeakers({ seats: [gato, bea, ana], tokens, viewerId });

describe('the speakers of a table', () => {
  test('colours the seats in the order of their position, whatever the order given', () => {
    const speakers = table();
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'ana' } }).tint).toBe('1');
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'bea' } }).tint).toBe('2');
    expect(speakers.ofAuthor({ actor: { kind: 'companion', seatId: 's3' } }).tint).toBe('3');
  });

  test('breaks a tie of position by the id of the seat', () => {
    const speakers = createSpeakers({
      seats: [seat('b', 1, 'x'), seat('a', 1, 'y')],
      tokens: [],
      viewerId: 'x',
    });
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'y' } }).tint).toBe('1');
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'x' } }).tint).toBe('2');
  });

  test('gives eight seats eight different colours and starts over after them', () => {
    const seats = Array.from({ length: SPEAKER_COLOURS + 1 }, (_, i) =>
      seat(`s${i}`, i + 1, `u${i}`),
    );
    const speakers = createSpeakers({ seats, tokens: [], viewerId: 'u0' });
    const tints = seats.map(
      ({ userId }) =>
        speakers.ofAuthor({ actor: { kind: 'person', userId: userId as string } }).tint,
    );
    expect(new Set(tints.slice(0, SPEAKER_COLOURS)).size).toBe(SPEAKER_COLOURS);
    expect(tints[SPEAKER_COLOURS]).toBe('1');
  });

  test('paints the game master gold, and what it voices', () => {
    const speakers = table('ana', [token('orc', { side: 'foe' }), token('lost')]);
    expect(speakers.ofAuthor({ actor: { kind: 'ai_gm' } })).toStrictEqual({
      tint: 'gm',
      you: false,
    });
    expect(speakers.ofToken('orc')).toStrictEqual({ tint: 'gm', you: false });
    expect(speakers.ofToken('lost')).toStrictEqual({ tint: 'gm', you: false });
    expect(speakers.ofToken('nobody')).toStrictEqual({ tint: 'gm', you: false });
    expect(speakers.ofAuthor({ actor: { kind: 'ai_gm' }, tokenId: 'nobody' })).toStrictEqual({
      tint: 'gm',
      you: false,
    });
  });

  test("keeps a creature of another side the game master's even if it names a seat", () => {
    const speakers = table('ana', [
      token('charmed', { side: 'foe', ownerId: 'ana', characterId: 'c-s1' }),
    ]);
    expect(speakers.ofToken('charmed')).toStrictEqual({ tint: 'gm', you: false });
  });

  test('gives a character and its token the same colour in the chat and on the board', () => {
    const tokens = [
      token('t-ana', { ownerId: 'ana', characterId: 'c-s1' }),
      token('t-gato', { characterId: 'c-s3' }),
      token('t-bea', { ownerId: 'bea' }),
    ];
    const speakers = table('bea', tokens);
    expect(speakers.ofToken('t-ana').tint).toBe('1');
    expect(speakers.ofToken('t-gato').tint).toBe('3');
    expect(speakers.ofToken('t-bea').tint).toBe('2');
    expect(
      speakers.ofAuthor({ actor: { kind: 'person', userId: 'ana' }, tokenId: 't-ana' }).tint,
    ).toBe('1');
    expect(speakers.ofAuthor({ actor: { kind: 'ai_gm' }, tokenId: 't-gato' }).tint).toBe('3');
  });

  test('prefers the character of a token to its owner', () => {
    const speakers = table('ana', [token('t', { ownerId: 'ana', characterId: 'c-s2' })]);
    expect(speakers.ofToken('t').tint).toBe('2');
  });

  test('colours a person with no character, and one with no seat, grey', () => {
    const speakers = createSpeakers({
      seats: [seat('s1', 1, 'ana', [])],
      tokens: [token('t', { ownerId: 'ana' })],
      viewerId: 'ana',
    });
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'ana' } }).tint).toBe('neutral');
    expect(speakers.ofToken('t').tint).toBe('neutral');
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'zed' } }).tint).toBe('neutral');
    expect(speakers.ofAuthor({ actor: { kind: 'companion', seatId: 'gone' } }).tint).toBe(
      'neutral',
    );
  });

  test('greys a token of the party whose owner has no seat, and marks it yours when it is', () => {
    const speakers = table('ana', [
      token('mine', { ownerId: 'master' }),
      token('theirs', { ownerId: 'other' }),
    ]);
    expect(speakers.ofToken('mine')).toStrictEqual({ tint: 'neutral', you: false });
    const master = createSpeakers({
      seats: [ana],
      tokens: [token('mine', { ownerId: 'master' })],
      viewerId: 'master',
    });
    expect(master.ofToken('mine')).toStrictEqual({ tint: 'neutral', you: true });
  });

  test('uses the speaker of the actor when the token is not known', () => {
    const speakers = table();
    expect(
      speakers.ofAuthor({ actor: { kind: 'person', userId: 'bea' }, tokenId: 'elsewhere' }).tint,
    ).toBe('2');
  });

  test('marks as yours what you wrote and what your character says', () => {
    const speakers = table('ana', [
      token('t-ana', { characterId: 'c-s1' }),
      token('t-bea', { ownerId: 'bea' }),
    ]);
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'ana' } }).you).toBe(true);
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'bea' } }).you).toBe(false);
    expect(speakers.ofAuthor({ actor: { kind: 'companion', seatId: 's1' } }).you).toBe(true);
    expect(speakers.ofToken('t-ana').you).toBe(true);
    expect(speakers.ofToken('t-bea').you).toBe(false);
    expect(speakers.ofAuthor({ actor: { kind: 'ai_gm' } }).you).toBe(false);
  });

  test('marks as yours what a person without a seat wrote, even through a creature', () => {
    const speakers = createSpeakers({
      seats: [ana],
      tokens: [token('orc', { side: 'foe' })],
      viewerId: 'master',
    });
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'master' } })).toStrictEqual({
      tint: 'neutral',
      you: true,
    });
    expect(
      speakers.ofAuthor({ actor: { kind: 'person', userId: 'master' }, tokenId: 'orc' }),
    ).toStrictEqual({ tint: 'gm', you: true });
  });

  test('finds the seat of a token among several characters of the seat', () => {
    const speakers = createSpeakers({
      seats: [seat('s1', 1, 'ana', ['c-a', 'c-b']), seat('s2', 2, 'bea')],
      tokens: [token('t', { characterId: 'c-b' })],
      viewerId: 'bea',
    });
    expect(speakers.ofToken('t')).toStrictEqual({ tint: '1', you: false });
  });

  test('does not mark as yours a person who is not the viewer, with or without a seat', () => {
    const speakers = createSpeakers({ seats: [], tokens: [], viewerId: 'ana' });
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'bea' } }).you).toBe(false);
    expect(speakers.ofAuthor({ actor: { kind: 'person', userId: 'ana' } }).you).toBe(true);
  });

  test('marks as yours only a person, whatever else the actor carries', () => {
    const speakers = createSpeakers({ seats: [], tokens: [], viewerId: 'ana' });
    const companion = { kind: 'companion', seatId: 'gone', userId: 'ana' } as GameActor;
    expect(speakers.ofAuthor({ actor: companion }).you).toBe(false);
  });

  test("does not mark as yours a line another person said through someone else's token", () => {
    const speakers = table('ana', [token('t-bea', { ownerId: 'bea' })]);
    expect(
      speakers.ofAuthor({ actor: { kind: 'person', userId: 'bea' }, tokenId: 't-bea' }),
    ).toStrictEqual({ tint: '2', you: false });
  });
});
