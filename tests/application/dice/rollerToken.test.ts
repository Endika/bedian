import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../src/application/campaign/CampaignSeats';
import { rollerPiece } from '../../../src/application/dice/rollerToken';
import { token } from '../ai/contextFixtures';

const seat = (userId: string, characters: Seat['characters']): Seat => ({
  id: `seat-${userId}`,
  controller: 'player',
  position: 1,
  userId,
  displayName: userId,
  characters,
  isMe: false,
});

describe('rollerPiece', () => {
  const aldara = token({ id: 't-a', label: 'Aldara', characterId: 'c-a', ownerId: 'u-1' });
  const brann = token({ id: 't-b', label: 'Brann', characterId: 'c-b', ownerId: 'u-1' });

  test('is the token the roll names, whoever owns it', () => {
    expect(rollerPiece({ actorId: 'u-9', actorTokenId: 't-b' }, [aldara, brann], [])).toEqual({
      label: 'Brann',
      side: 'party',
      face: null,
    });
  });

  test('looks for the seat of the roller and no other', () => {
    const seats = [
      seat('u-2', [{ id: 'c-a', name: 'Aldara', principal: true }]),
      seat('u-1', [{ id: 'c-b', name: 'Brann', principal: true }]),
    ];
    const plain = token({ id: 't-p', label: 'Plain', characterId: null, ownerId: 'u-0' });
    expect(rollerPiece({ actorId: 'u-1' }, [aldara, brann, plain], seats)?.label).toBe('Brann');
    expect(rollerPiece({ actorId: 'u-3' }, [aldara], seats)).toBeNull();
  });

  test('has none for a person with no piece, such as the game master, and none of a foe they own', () => {
    expect(rollerPiece({ actorId: 'u-gm' }, [aldara, brann], [])).toBeNull();
    const foe = token({ id: 't-f', side: 'foe', ownerId: 'u-gm', characterId: null });
    expect(rollerPiece({ actorId: 'u-gm' }, [foe], [])).toBeNull();
    expect(rollerPiece({ actorId: 'u-1', actorTokenId: 'gone' }, [], [])).toBeNull();
  });

  test.each([['mercader', 'stock:mercader']])(
    'shows what the group is shown of a token disguised with %s',
    (portrait, face) => {
      const disguised = token({
        id: 't-d',
        label: 'Verdadero',
        side: 'party',
        portraitAssetId: 'asset-1',
        cover: { label: 'Mercader', side: 'neutral', portrait },
      });
      expect(rollerPiece({ actorId: 'u-1' }, [disguised], [])).toEqual({
        label: 'Mercader',
        side: 'neutral',
        face,
      });
    },
  );
});
