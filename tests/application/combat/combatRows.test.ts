import { describe, expect, test } from 'vitest';
import { combatRows } from '../../../src/application/combat/combatRows';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { boardToken } from '../../server/board/boardFixtures';

const aria = boardToken({
  id: 'p1',
  side: 'party',
  label: 'Aria',
  hpCurrent: 8,
  hpMax: 20,
  portraitAssetId: 'asset-1',
  defaultPortrait: 'elfo-f-magico',
  conditions: ['prone'],
  exhaustion: 2,
});
const goblin = boardToken({
  id: 'g1',
  side: 'foe',
  ownerId: null,
  label: 'Goblin',
  hpCurrent: null,
  hpMax: null,
  hpState: 'bloodied',
  portraitAssetId: 'asset-2',
  conditions: ['prone'],
});

describe('the rows of the order', () => {
  const view = combatView([
    entry({ position: 1, tokenIds: ['p1'], label: 'Aria', mine: true }),
    entry({ position: 2, tokenIds: ['g1', 'g2'], label: 'Goblin', side: 'foe', count: 2 }),
    entry({ position: 3, tokenIds: [], label: null, side: null, count: 0, initiative: null }),
  ]);

  test('take what the slot does not carry from the token of the board', () => {
    const [first, second, third] = combatRows(view, [aria, goblin], false);
    expect(first).toMatchObject({
      name: 'Aria',
      initial: 'A',
      portraitAssetId: 'asset-1',
      defaultPortrait: 'elfo-f-magico',
      tokenId: 'p1',
      hp: { state: 'bloodied', word: 'Malherido', numbers: '8/20 PG', fill: 0.4 },
      badges: [
        { name: 'Derribado', code: 'De' },
        { name: 'Cansancio 2', code: 'C2' },
      ],
    });
    expect(second).toMatchObject({
      name: 'Goblin (2)',
      tokenId: 'g1',
      portraitAssetId: 'asset-2',
      hp: null,
      badges: [],
    });
    expect(third).toMatchObject({
      name: 'Desconocido',
      initial: '?',
      tokenId: null,
      portraitAssetId: null,
      defaultPortrait: null,
      hp: null,
      badges: [],
    });
  });

  test('say that a character is dead in place of its conditions', () => {
    const dead = {
      ...aria,
      characterId: 'c1',
      deathSaves: { successes: 0, failures: 3, stable: false },
    };
    expect(combatRows(view, [dead], false)[0]?.badges).toStrictEqual([
      { name: 'Muerto', code: '†' },
    ]);
  });

  test('skip the ids the board does not show, and use the first that it does', () => {
    const one = combatView([entry({ tokenIds: ['gone', 'g1'], count: 2 })]);
    expect(combatRows(one, [goblin], false)[0]?.tokenId).toBe('g1');
  });
});
