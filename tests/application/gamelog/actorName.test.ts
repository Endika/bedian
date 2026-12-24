import { describe, expect, test } from 'vitest';
import { actorName, type NameBook } from '../../../src/application/gamelog/actorName';

const book = (over: Partial<NameBook> = {}): NameBook => ({
  userId: 'ana',
  ownName: 'Ana',
  gmId: 'ivo',
  nameOf: (id) => (id === 'eva' ? 'Eva' : undefined),
  companionName: (id) => (id === 'c1' ? 'Bruni' : undefined),
  ...over,
});

describe('actorName', () => {
  test('calls the AI the master and a companion a companion', () => {
    expect(actorName({ kind: 'ai_gm' }, book())).toBe('El máster');
    expect(actorName({ kind: 'companion', seatId: 's' }, book())).toBe('Un compañero');
  });

  test('calls a companion by the character of its seat when it is known', () => {
    expect(actorName({ kind: 'companion', seatId: 'c1' }, book())).toBe('Bruni');
  });

  test('uses the own name of the person looking, or you', () => {
    expect(actorName({ kind: 'person', userId: 'ana' }, book())).toBe('Ana');
    expect(actorName({ kind: 'person', userId: 'ana' }, book({ ownName: null }))).toBe('Tú');
  });

  test('uses the name of another member, or someone', () => {
    expect(actorName({ kind: 'person', userId: 'eva' }, book())).toBe('Eva');
    expect(actorName({ kind: 'person', userId: 'leo' }, book())).toBe('Alguien de la mesa');
  });

  test('calls the person who directs the master, unless a seat gives them a name', () => {
    expect(actorName({ kind: 'person', userId: 'ivo' }, book())).toBe('El máster');
    expect(actorName({ kind: 'person', userId: 'eva' }, book({ gmId: 'eva' }))).toBe('Eva');
  });
});
