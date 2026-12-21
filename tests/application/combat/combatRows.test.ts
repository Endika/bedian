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

  test('tell how a lone creature stands, in the words the viewer is given', () => {
    const alone = combatView([entry({ tokenIds: ['g1'], side: 'foe' })]);
    expect(combatRows(alone, [goblin], false)[0]).toMatchObject({
      hp: { state: 'bloodied', word: 'Malherido', numbers: null, fill: null },
      badges: [{ name: 'Derribado' }],
    });
  });

  test('read the numbers of a creature that is not the party only as the game master', () => {
    const hurt = boardToken({ id: 'g1', side: 'foe', ownerId: null, hpCurrent: 3, hpMax: 10 });
    const one = combatView([entry({ tokenIds: ['g1'], side: 'foe' })]);
    expect(combatRows(one, [hurt], true)[0]?.hp).toMatchObject({ numbers: '3/10 PG', fill: 0.3 });
    expect(combatRows(one, [hurt], false)[0]?.hp).toMatchObject({
      state: 'bloodied',
      numbers: null,
      fill: null,
    });
  });

  test('skip the ids the board does not show, and use the first that it does', () => {
    const one = combatView([entry({ tokenIds: ['gone', 'g1'], count: 2 })]);
    expect(combatRows(one, [goblin], false)[0]?.tokenId).toBe('g1');
  });

  test('have no hit points for a token that has none to show', () => {
    const bare = boardToken({ id: 'g1', side: 'foe', hpCurrent: null, hpMax: null, hpState: null });
    expect(combatRows(combatView([entry({ tokenIds: ['g1'] })]), [bare], false)[0]?.hp).toBeNull();
  });
});
