import { describe, expect, test } from 'vitest';
import {
  BORDER_STEP,
  borderCommand,
  borderEntry,
  borderFormOf,
  NEUTRAL_BORDER,
} from '../../../../src/application/board/table/tokenBorderMenu';
import { entriesOf } from '../../../../src/application/board/table/tokenMenu';
import { boardToken } from '../../../server/board/boardFixtures';

const aldara = (borderColor: string | null = null) =>
  boardToken({ label: 'Aldara', ownerId: 'u1', borderColor });

describe('the entry of the border', () => {
  test('goes to its own step, with its own words', () => {
    expect(borderEntry).toStrictEqual({
      id: 'border',
      label: 'Color del borde',
      command: { kind: 'step', step: 'border' },
    });
    expect(BORDER_STEP).toBe('border');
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

  test.each([['bars']])('is none at the step %j', (step) => {
    expect(borderFormOf(aldara(), step)).toBeNull();
  });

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

  test.each([['']])('refuses %j, which the database would', (color) => {
    expect(borderCommand(aldara(), color)).toBeNull();
  });
});
