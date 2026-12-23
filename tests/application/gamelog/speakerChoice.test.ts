import { describe, expect, test } from 'vitest';
import { GAME_MASTER_VOICE, speakerChoice } from '../../../src/application/gamelog/speakerChoice';

const token = (id: string, ownerId: string | null, label: string, side = 'party') =>
  ({ id, ownerId, label, side }) as never;

const PIPO_UNO = token('a1', 'ana', 'Pipo Uno');
const PIPO_DOS = token('a2', 'ana', 'Pipo Dos');
const OTHER = token('b1', 'eva', 'Mara');
const NPC = token('c1', null, 'Gul');
const FOE = token('d1', null, 'Orco', 'foe');
const ana = { userId: 'ana', isGm: false };
const gm = { userId: 'eva', isGm: true };

describe('who gets a picker', () => {
  test('a player with no token, or one, is not asked', () => {
    expect(speakerChoice([], ana, null, null)).toBeNull();
    expect(speakerChoice([PIPO_UNO, OTHER, NPC, FOE], ana, null, null)).toBeNull();
  });

  test('a player with two party tokens of their own is asked', () => {
    const choice = speakerChoice([PIPO_UNO, PIPO_DOS], ana, null, null);
    expect(choice?.voices).toStrictEqual([
      { id: 'a1', label: 'Pipo Uno' },
      { id: 'a2', label: 'Pipo Dos' },
    ]);
  });

  test('a token that is not of the party, or not theirs, is not a voice of the player', () => {
    const mine = token('a3', 'ana', 'Lobo', 'foe');
    expect(speakerChoice([PIPO_UNO, mine, OTHER, NPC], ana, null, null)).toBeNull();
    const choice = speakerChoice([PIPO_UNO, PIPO_DOS, mine, OTHER, NPC], ana, null, null);
    expect(choice?.voices.map((voice) => voice.id)).toStrictEqual(['a1', 'a2']);
  });

  test('the game master is asked with a single party token, and never with none', () => {
    expect(speakerChoice([], gm, null, null)).toBeNull();
    expect(speakerChoice([FOE], gm, null, null)).toBeNull();
    expect(speakerChoice([NPC], gm, null, null)?.voices).toStrictEqual([
      GAME_MASTER_VOICE,
      { id: 'c1', label: 'Gul' },
    ]);
  });
});

describe('who speaks', () => {
  const both = [PIPO_DOS, PIPO_UNO];

  test('a player speaks through the selected token when it is theirs', () => {
    expect(speakerChoice(both, ana, null, 'a2')?.current).toBe('a2');
  });

  test('a picked token that is gone, or never was theirs, gives way to the default', () => {
    expect(speakerChoice(both, ana, 'zz', 'a2')?.current).toBe('a2');
    expect(speakerChoice(both, ana, 'b1', null)?.current).toBe('a1');
  });
});
