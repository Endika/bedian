import { describe, expect, test } from 'vitest';
import { GAME_MASTER_VOICE, speakerChoice } from '../../../src/application/gamelog/speakerChoice';

const token = (id: string, ownerId: string | null, label: string, side = 'party') =>
  ({ id, ownerId, label, side, characterId: `sheet-${id}` }) as never;

const PIPO_UNO = token('a1', 'ana', 'Pipo Uno');
const PIPO_DOS = token('a2', 'ana', 'Pipo Dos');
const OTHER = token('b1', 'eva', 'Mara');
const NPC = token('c1', null, 'Gul');
const FOE = token('d1', null, 'Orco', 'foe');
const ana = { userId: 'ana', isGm: false, aiRuns: false, turnOf: [], companions: [] };
const gm = { userId: 'eva', isGm: true, aiRuns: false, turnOf: [], companions: [] };

describe('who gets a picker', () => {
  test('a player with no token has no voice', () => {
    expect(speakerChoice([], ana, undefined, null)).toBeNull();
    expect(speakerChoice([OTHER, NPC, FOE], ana, undefined, null)).toBeNull();
  });

  test('a player with a single token speaks through it', () => {
    expect(speakerChoice([PIPO_UNO, OTHER, NPC, FOE], ana, undefined, null)).toStrictEqual({
      voices: [{ id: 'a1', label: 'Pipo Uno' }],
      current: 'a1',
    });
  });

  test('a player with two party tokens of their own is asked', () => {
    const choice = speakerChoice([PIPO_UNO, PIPO_DOS], ana, undefined, null);
    expect(choice?.voices).toStrictEqual([
      { id: 'a1', label: 'Pipo Uno' },
      { id: 'a2', label: 'Pipo Dos' },
    ]);
  });

  test('a token that is not of the party, or not theirs, is not a voice of the player', () => {
    const mine = token('a3', 'ana', 'Lobo', 'foe');
    expect(speakerChoice([mine, OTHER, NPC], ana, undefined, null)).toBeNull();
    const choice = speakerChoice([PIPO_UNO, PIPO_DOS, mine, OTHER, NPC], ana, undefined, null);
    expect(choice?.voices.map((voice) => voice.id)).toStrictEqual(['a1', 'a2']);
  });

  test('the game master is asked with a single party token, and never with none', () => {
    expect(speakerChoice([], gm, undefined, null)).toBeNull();
    expect(speakerChoice([FOE], gm, undefined, null)).toBeNull();
    expect(speakerChoice([NPC], gm, undefined, null)?.voices).toStrictEqual([
      GAME_MASTER_VOICE,
      { id: 'c1', label: 'Gul' },
    ]);
  });
});

describe('who speaks', () => {
  const both = [PIPO_DOS, PIPO_UNO];

  test('a player speaks through the selected token when it is theirs', () => {
    expect(speakerChoice(both, ana, undefined, 'a2')?.current).toBe('a2');
  });

  test('a player speaks as whichever of theirs has the turn, unless they pick another', () => {
    const turn = { ...ana, turnOf: ['b1', 'a2'] };
    expect(speakerChoice([...both, OTHER], turn, undefined, 'a1')?.current).toBe('a2');
    expect(speakerChoice([...both, OTHER], turn, 'a1', null)?.current).toBe('a1');
    expect(speakerChoice(both, { ...ana, turnOf: ['a1', 'a2'] }, undefined, 'a2')?.current).toBe(
      'a2',
    );
    expect(speakerChoice(both, { ...ana, turnOf: ['b1'] }, undefined, 'a2')?.current).toBe('a2');
  });

  test('a picked token that is gone, or never was theirs, gives way to the default', () => {
    expect(speakerChoice(both, ana, 'zz', 'a2')?.current).toBe('a2');
    expect(speakerChoice(both, ana, 'b1', null)?.current).toBe('a1');
  });

  test('whoever runs the table speaks as the game master until they pick a voice', () => {
    expect(speakerChoice([OTHER, ...both], gm, undefined, 'b1')?.current).toBeNull();
    expect(speakerChoice([OTHER, ...both], gm, 'b1', null)?.current).toBe('b1');
  });

  test('whoever made a table the AI runs speaks as their character, never as another', () => {
    const maker = { ...gm, aiRuns: true };
    const wolf = token('b2', 'eva', 'Lobo');
    expect(speakerChoice([...both, OTHER], maker, undefined, 'a1')?.current).toBe('b1');
    expect(speakerChoice([...both, OTHER, wolf], maker, undefined, 'b2')?.current).toBe('b2');
    expect(speakerChoice(both, maker, undefined, 'a1')?.current).toBeNull();
    expect(speakerChoice([...both, OTHER], maker, null, null)?.current).toBeNull();
  });

  test('a companion the AI plays is a voice to pick, never the one proposed', () => {
    const maker = { ...gm, aiRuns: true, companions: ['sheet-b0'] };
    const marga = token('b0', 'eva', 'Marga');
    expect(speakerChoice([marga, OTHER], maker, undefined, 'b0')?.current).toBe('b1');
    expect(speakerChoice([marga, OTHER], maker, 'b0', null)?.current).toBe('b0');
    expect(speakerChoice([marga], maker, undefined, 'b0')?.current).toBeNull();
  });
});
