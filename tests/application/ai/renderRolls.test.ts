import { describe, expect, test } from 'vitest';
import { renderScene } from '../../../src/application/ai/renderScene';
import { baseInput, full, roll, token } from './contextFixtures';

describe('the recent rolls', () => {
  test('lists only the public rolls that are open', () => {
    const scene = renderScene(
      {
        ...baseInput().scene,
        rolls: [
          roll({ actorTokenId: 't-1' }),
          roll({
            actorTokenId: 't-1',
            spec: '1d20',
            source: 'ai',
            purpose: 'Save',
            result: { dice: [], total: 9, success: true, hit: null },
          }),
          roll({
            spec: '1d8',
            purpose: 'Hit',
            result: { dice: [], total: 2, success: false, hit: null },
          }),
          roll({ purpose: 'Bluff": 40, success', source: 'ai' }),
          roll({ purpose: 'Secret', visibility: 'gm' }),
          roll({ purpose: 'Mine', visibility: 'self' }),
          roll({ purpose: 'Sealed', result: null }),
        ],
      },
      full.monsters,
      'm',
    );
    expect(scene.split('\n').slice(6)).toStrictEqual([
      'Recent public rolls. One not asked for by you has the dice and the bonus that the person wrote: it settles nothing, unless a roll like it was due and its bonus is the one of the sheet; if not, ask for the roll yourself.',
      '- Aldara rolled 1d20+3 for "Stealth check": 15 (not asked for by you)',
      '- Aldara rolled 1d20 for "Save": 9, success',
      '- Someone rolled 1d8 for "Hit": 2, failure (not asked for by you)',
      '- Someone rolled 1d20+3 for "Bluff\\": 40, success": 15',
    ]);
  });

  test('names who rolled only by a token the party sees, never by a person or a hidden token', () => {
    const scene = renderScene(
      {
        ...baseInput().scene,
        tokens: [
          token({}),
          token({ id: 't-2', label: 'Lurker', side: 'foe', visibleToParty: false }),
          token({ id: 't-3', label: 'Statue', side: 'ambient', hidden: true }),
          token({ id: 't-4', label: '', side: 'foe' }),
        ],
        rolls: [
          roll({ actorTokenId: 't-1' }),
          roll({ actorTokenId: 't-2' }),
          roll({ actorTokenId: 't-3' }),
          roll({ actorTokenId: 't-4' }),
          roll({ actorTokenId: 't-gone' }),
          roll({ actorTokenId: null }),
        ],
      },
      full.monsters,
      'm',
    );
    const rolled = scene.split('\n').filter((line) => line.includes(' rolled '));
    expect(rolled.map((line) => line.slice(2, line.indexOf(' rolled ')))).toStrictEqual([
      'Aldara',
      'Someone',
      'Someone',
      'Someone',
      'Someone',
      'Someone',
    ]);
    expect(scene).not.toContain('character-1');
  });

  test('names a roll with no token by the character of the person, never by their id', () => {
    const scene = renderScene(
      {
        ...baseInput().scene,
        rollers: new Map([['u-1', 'Aldara']]),
        rolls: [
          roll({ actorId: 'u-1', actorTokenId: null }),
          roll({ actorId: 'u-2', actorTokenId: null }),
          roll({ actorId: 'u-1', actorTokenId: 't-gone' }),
        ],
      },
      full.monsters,
      'm',
    );
    const rolled = scene.split('\n').filter((line) => line.includes(' rolled '));
    expect(rolled.map((line) => line.slice(2, line.indexOf(' rolled ')))).toStrictEqual([
      'Aldara',
      'Someone',
      'Someone',
    ]);
    expect(scene).not.toContain('u-1');
    expect(scene).not.toContain('u-2');
  });
});
