import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import { ownCharacterToken } from '../../../src/application/table/ownSheet';
import { boardToken } from '../../server/board/boardFixtures';

const seat = (controller: Seat['controller'], characterId: string): Seat => ({
  id: `seat-${characterId}`,
  controller,
  position: 1,
  userId: null,
  displayName: null,
  characters: [{ id: characterId, name: 'Alguien', principal: true }],
  isMe: false,
});

describe('ownCharacterToken', () => {
  const tokens = [
    boardToken({ id: 'a', ownerId: 'u1', characterId: null }),
    boardToken({ id: 'b', ownerId: 'u2', characterId: 'c2' }),
    boardToken({ id: 'c', ownerId: 'u1', characterId: 'c1' }),
    boardToken({ id: 'd', ownerId: 'u1', characterId: 'c3' }),
  ];

  test('is the first token of the person that stands for a character', () => {
    expect(ownCharacterToken(tokens, 'u1', [])?.id).toBe('c');
    expect(ownCharacterToken(tokens, 'u3', [])).toBeNull();
  });

  test('is of one they play before one an AI plays for them', () => {
    expect(ownCharacterToken(tokens, 'u1', [seat('ai', 'c1'), seat('player', 'c3')])?.id).toBe('d');
    expect(ownCharacterToken(tokens, 'u1', [seat('ai', 'c1'), seat('ai', 'c3')])?.id).toBe('c');
  });
});
