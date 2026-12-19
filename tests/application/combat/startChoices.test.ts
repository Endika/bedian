import { describe, expect, test } from 'vitest';
import {
  startChoices,
  startRequestOf,
  startsTicked,
} from '../../../src/application/combat/startChoices';
import { boardToken } from '../../server/board/boardFixtures';

const party = (id: string, label: string) => boardToken({ id, label, side: 'party' });
const foe = (id: string, label: string, over = {}) =>
  boardToken({ id, label, side: 'foe', ownerId: null, visibleToParty: true, ...over });

describe('who may fight', () => {
  test('is the party, the foes and neutrals in view, and apart the ones out of sight', () => {
    const choices = startChoices([
      party('p1', 'Aria'),
      foe('f1', 'Orco'),
      boardToken({ id: 'n1', label: 'Vaca', side: 'neutral', visibleToParty: true }),
      foe('f2', 'Asesino', { hidden: true }),
      foe('f3', 'Lobo', { visibleToParty: false }),
      boardToken({ id: 'a1', label: 'Mesa', side: 'ambient', visibleToParty: true }),
    ]);
    expect(choices.party.map(({ id }) => id)).toStrictEqual(['p1']);
    expect(choices.inView.map(({ id }) => id)).toStrictEqual(['f1', 'n1']);
    expect(choices.hidden.map(({ id }) => id)).toStrictEqual(['f2', 'f3']);
  });

  test('offers someone of the party once, whether in view or not', () => {
    const choices = startChoices([
      boardToken({ id: 'p1', label: 'Aria', side: 'party', visibleToParty: true }),
      boardToken({ id: 'p2', label: 'Bron', side: 'party', visibleToParty: false }),
    ]);
    expect(choices.party.map(({ id }) => id)).toStrictEqual(['p1', 'p2']);
    expect(choices.inView).toStrictEqual([]);
    expect(choices.hidden).toStrictEqual([]);
  });

  test('says each one side, and leaves scenery out', () => {
    const choices = startChoices([
      party('p1', 'Aria'),
      foe('f1', 'Orco'),
      boardToken({ id: 'n1', label: 'Vaca', side: 'neutral', visibleToParty: true }),
      boardToken({ id: 'a1', label: 'Mesa', side: 'ambient' }),
    ]);
    expect([...choices.party, ...choices.inView]).toStrictEqual([
      { id: 'p1', label: 'Aria', side: 'party' },
      { id: 'f1', label: 'Orco', side: 'foe' },
      { id: 'n1', label: 'Vaca', side: 'neutral' },
    ]);
    expect(choices.hidden).toStrictEqual([]);
  });

  test('leaves out the fallen and the dead, and keeps a character that is dying', () => {
    const hp = { hpCurrent: 0, hpMax: 7 };
    const dead = { successes: 0, failures: 3, stable: false };
    const choices = startChoices([
      boardToken({ id: 'p1', side: 'party', characterId: 'c1', ...hp }),
      boardToken({ id: 'p2', side: 'party', characterId: 'c2', ...hp, deathSaves: dead }),
      foe('f1', 'Orco', hp),
      foe('f2', 'Orco'),
    ]);
    expect(choices.party.map(({ id }) => id)).toStrictEqual(['p1']);
    expect(choices.inView).toStrictEqual([{ id: 'f2', label: 'Orco', side: 'foe' }]);
  });

  test('is told apart by place when several share a name, and not otherwise', () => {
    const choices = startChoices([
      foe('f1', 'Goblin'),
      foe('f2', 'Goblin'),
      foe('f3', 'Goblin', { hidden: true }),
      foe('f4', 'Ogro'),
    ]);
    expect(choices.inView.map(({ label }) => label)).toStrictEqual([
      'Goblin (1 de 3)',
      'Goblin (2 de 3)',
      'Ogro',
    ]);
    expect(choices.hidden.map(({ label }) => label)).toStrictEqual(['Goblin (3 de 3)']);
  });

  test('starts ticked for the party and the ones in view only', () => {
    const choices = startChoices([
      party('p1', 'Aria'),
      foe('f1', 'Orco'),
      foe('f2', 'Asesino', { hidden: true }),
    ]);
    expect(startsTicked(choices)).toStrictEqual(['p1', 'f1']);
  });
});

describe('the request', () => {
  test('is the ticked ones, and of the surprised only those that fight', () => {
    expect(startRequestOf(['a', 'b', 'c'], ['b', 'z'])).toStrictEqual({
      tokenIds: ['a', 'b', 'c'],
      surprised: ['b'],
    });
    expect(startRequestOf([], ['b'])).toStrictEqual({ tokenIds: [], surprised: [] });
  });
});
