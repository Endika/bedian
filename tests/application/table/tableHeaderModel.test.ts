import { describe, expect, test } from 'vitest';
import { tableHeaderModel } from '../../../src/application/table/tableHeaderModel';

const model = (role: 'gm' | 'player' | null, gmMode: 'humano' | 'copiloto' | 'ia' | null) =>
  tableHeaderModel({ role, gmMode, quick: false });

describe('what the header offers', () => {
  test.each(['humano', 'copiloto'] as const)(
    'whoever holds the role of game master with %s reads the scenes and has the whole menu',
    (gmMode) => {
      expect(model('gm', gmMode)).toStrictEqual({
        menu: 'Máster',
        scenes: true,
        help: false,
        items: ['scenes', 'day', 'session', 'sound', 'manage'],
      });
    },
  );

  test('the owner of an adventure the AI runs has a reduced menu, with the help and no scenes', () => {
    expect(model('gm', 'ia')).toStrictEqual({
      menu: 'Máster',
      scenes: false,
      help: true,
      items: ['day', 'session', 'sound', 'manage'],
    });
  });

  test.each(['humano', 'copiloto', 'ia', null] as const)(
    'a player never reads scenes, whoever runs the game (%s)',
    (gmMode) => {
      expect(model('player', gmMode)).toStrictEqual({
        menu: 'Mesa',
        scenes: false,
        help: false,
        items: ['day', 'sound', 'session', 'manage'],
      });
    },
  );

  test('has no menu until the role is known', () => {
    expect(model(null, null)).toStrictEqual({ menu: null, scenes: false, help: false, items: [] });
  });

  test('the quick game has only the sound, whatever the role', () => {
    for (const role of ['gm', 'player', null] as const) {
      expect(tableHeaderModel({ role, gmMode: 'ia', quick: true })).toStrictEqual({
        menu: 'Mesa',
        scenes: false,
        help: false,
        items: ['sound'],
      });
    }
  });
});
