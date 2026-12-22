import { describe, expect, test } from 'vitest';
import {
  BORDER_STEP,
  borderCommand,
  borderEntry,
  borderFormOf,
  NEUTRAL_BORDER,
} from '../../../../src/application/board/table/tokenBorderMenu';
import { entriesOf, rootEntries } from '../../../../src/application/board/table/tokenMenu';
import { boardToken } from '../../../server/board/boardFixtures';

const aldara = (borderColor: string | null = null) =>
  boardToken({ label: 'Aldara', ownerId: 'u1', borderColor });
const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);

describe('the entry of the border', () => {
  test('goes to its own step, with its own words', () => {
    expect(borderEntry).toStrictEqual({
      id: 'border',
      label: 'Color del borde',
      command: { kind: 'step', step: 'border' },
    });
    expect(BORDER_STEP).toBe('border');
  });

  test('is in the menu of the game master of any token, scenery included, and of a disguised one', () => {
    const foe = boardToken({ side: 'foe', ownerId: null });
    expect(ids(rootEntries(foe, []))).toContain('border');
    expect(ids(rootEntries(boardToken({ side: 'ambient', ownerId: null }), []))).toContain(
      'border',
    );
    expect(
      ids(
        rootEntries({ ...foe, cover: { label: 'Mercader', side: 'neutral', portrait: null } }, []),
      ),
    ).toContain('border');
  });

  test('is not in the menu of a token with copies, or of a copy', () => {
    const original = boardToken({ id: 'o', side: 'foe', ownerId: null });
    const twin = boardToken({ id: 'c', side: 'foe', ownerId: null, copyOf: 'o' });
    expect(ids(rootEntries(original, [original, twin]))).not.toContain('border');
    expect(ids(rootEntries(twin, [original, twin]))).not.toContain('border');
  });

  test('is in the menu of the person who carries the token, and not in that of anybody else', () => {
    expect(ids(entriesOf('root', aldara(), [], [], false, 'u1'))).toStrictEqual([
      'sheet',
      'bars',
      'border',
    ]);
    expect(ids(entriesOf('root', aldara(), [], [], false, 'u2'))).toStrictEqual(['sheet']);
  });

  test('has no entries at its step, which asks for the colour', () => {
    expect(entriesOf('border', aldara(), [], [], true, 'gm')).toStrictEqual([]);
    expect(entriesOf('border', aldara(), [], [], false, 'u1')).toStrictEqual([]);
  });
});

describe('the form of the border', () => {
  test('is the one of the token, with the colour it has', () => {
    expect(borderFormOf(aldara('#12ab9f'), 'border')).toStrictEqual({
      key: `border-${aldara().id}`,
      title: 'Borde de Aldara',
      ask: 'Color del borde',
      current: '#12ab9f',
    });
  });

  test('holds no colour for a token that wears the one of its side', () => {
    expect(borderFormOf(aldara(), 'border')?.current).toBeNull();
  });

  test.each([['root'], ['bars'], [{ hp: 'set' }], [{ bar: 'edit', place: 0 }]])(
    'is none at the step %j',
    (step) => {
      expect(borderFormOf(aldara(), step)).toBeNull();
    },
  );

  test('starts the picker at a neutral grey when there is nothing to start from', () => {
    expect(NEUTRAL_BORDER).toBe('#808080');
  });
});

describe('the change that a colour makes', () => {
  test('gives the token the colour, saying so without naming it', () => {
    expect(borderCommand(aldara(), '#12ab9f')).toStrictEqual({
      kind: 'border',
      color: '#12ab9f',
      done: 'La ficha «Aldara» tiene el borde de otro color.',
    });
  });

  test('changes one colour for another', () => {
    expect(borderCommand(aldara('#12ab9f'), '#ffffff')).toMatchObject({ color: '#ffffff' });
  });

  test('null gives the colour of its side back', () => {
    expect(borderCommand(aldara('#12ab9f'), null)).toStrictEqual({
      kind: 'border',
      color: null,
      done: 'La ficha «Aldara» vuelve al color de su bando.',
    });
  });

  test('changes nothing when the token has the colour already, or none and none is asked', () => {
    expect(borderCommand(aldara('#12ab9f'), '#12ab9f')).toBeNull();
    expect(borderCommand(aldara(), null)).toBeNull();
  });

  test.each([['#ABCDEF'], ['red'], ['#abc'], ['']])(
    'refuses %j, which the database would',
    (color) => {
      expect(borderCommand(aldara(), color)).toBeNull();
    },
  );
});
