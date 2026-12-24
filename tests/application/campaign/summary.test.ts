import { describe, expect, test } from 'vitest';
import {
  listedGames,
  QUICK_GAME_LEAD,
  roleLabel,
  roleLead,
} from '../../../src/application/campaign/summary';

describe('summary text', () => {
  test('the role is said to the person', () => {
    expect(roleLabel('gm')).toBe('Diriges');
    expect(roleLabel('player')).toBe('Juegas');
    expect(roleLead('gm')).toBe('Diriges esta campaña.');
    expect(roleLead('player')).toBe('Juegas en esta campaña.');
  });

  const summary = (id: string, kind: 'sandbox' | 'campaign', memberCount: number) =>
    ({ id, title: `T${id}`, kind, role: 'gm', memberCount, createdAt: '', ended: false }) as const;

  test('the list has the quick game first with its lead, then the campaigns in order', () => {
    expect(
      listedGames([
        summary('a', 'campaign', 2),
        summary('s', 'sandbox', 1),
        summary('b', 'campaign', 1),
      ]),
    ).toStrictEqual([
      {
        id: 's',
        title: 'Partida rápida',
        path: '/mesa',
        lead: QUICK_GAME_LEAD,
        detail: 'Diriges · 1 persona',
      },
      {
        id: 'a',
        title: 'Ta',
        path: '/campanas/a/mesa',
        lead: null,
        detail: 'Diriges · 2 personas',
      },
      { id: 'b', title: 'Tb', path: '/campanas/b/mesa', lead: null, detail: 'Diriges · 1 persona' },
    ]);
  });

  test('a campaign whose adventure is over says so', () => {
    const [, over] = listedGames([{ ...summary('a', 'campaign', 2), ended: true }]);
    expect(over?.detail).toBe('Diriges · 2 personas · Aventura terminada');
  });

  test('the list has the quick game first even before it was ever opened', () => {
    expect(listedGames([])).toStrictEqual([
      { id: 'quick', title: 'Partida rápida', path: '/mesa', lead: QUICK_GAME_LEAD, detail: null },
    ]);
  });
});
