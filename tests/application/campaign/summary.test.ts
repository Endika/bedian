import { describe, expect, test } from 'vitest';
import {
  listedGames,
  peopleLabel,
  QUICK_GAME_LEAD,
  roleLabel,
  roleLead,
  SANDBOX_LABEL,
  summaryPath,
  summaryTitle,
} from '../../../src/application/campaign/summary';

describe('summary text', () => {
  test('the role is said to the person', () => {
    expect(roleLabel('gm')).toBe('Diriges');
    expect(roleLabel('player')).toBe('Juegas');
    expect(roleLead('gm')).toBe('Diriges esta campaña.');
    expect(roleLead('player')).toBe('Juegas en esta campaña.');
  });

  test('people are counted in the singular for one', () => {
    expect(peopleLabel(1)).toBe('1 persona');
    expect(peopleLabel(2)).toBe('2 personas');
    expect(peopleLabel(0)).toBe('0 personas');
  });

  test('the sandbox is always the quick game, a campaign keeps its title', () => {
    expect(SANDBOX_LABEL).toBe('Partida rápida');
    expect(summaryTitle({ kind: 'sandbox', title: 'anything' })).toBe('Partida rápida');
    expect(summaryTitle({ kind: 'campaign', title: 'La mina' })).toBe('La mina');
  });

  test('every game opens at its table', () => {
    expect(summaryPath({ kind: 'sandbox', id: 'x' })).toBe('/mesa');
    expect(summaryPath({ kind: 'campaign', id: 'x' })).toBe('/campanas/x/mesa');
  });

  const summary = (id: string, kind: 'sandbox' | 'campaign', memberCount: number) =>
    ({ id, title: `T${id}`, kind, role: 'gm', memberCount, createdAt: '' }) as const;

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

  test('the list has the quick game first even before it was ever opened', () => {
    expect(listedGames([])).toStrictEqual([
      { id: 'quick', title: 'Partida rápida', path: '/mesa', lead: QUICK_GAME_LEAD, detail: null },
    ]);
  });
});
