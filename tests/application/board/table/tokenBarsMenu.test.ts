import { describe, expect, test } from 'vitest';
import {
  BAR_NAME_MESSAGE,
  BAR_NUMBERS_MESSAGE,
  barAmountCommand,
  barAmountFormOf,
  barEditCommand,
  barEntries,
  barFormOf,
  barsEntry,
  barsListEntries,
  isBarStep,
  mayAdjustToken,
  type TypedBar,
} from '../../../../src/application/board/table/tokenBarsMenu';
import { HP_AMOUNT_MESSAGE } from '../../../../src/application/board/table/tokenHp';
import { entriesOf, rootEntries } from '../../../../src/application/board/table/tokenMenu';
import type { TokenBar } from '../../../../src/domain/board/tokenBars';
import { boardToken } from '../../../server/board/boardFixtures';

const fuerza: TokenBar = { name: 'Fuerza', current: 4, max: 10, extra: 5, shown: false };
const magia: TokenBar = { name: 'Magia', current: 3, max: 3, extra: 0, shown: true };
const aldara = (bars = [fuerza, null, magia]) =>
  boardToken({ label: 'Aldara', ownerId: 'u1', bars });
const ids = (entries: { id: string }[]) => entries.map((entry) => entry.id);

const typed = (over: Partial<TypedBar> = {}): TypedBar => ({
  name: 'Fuerza',
  current: '4',
  max: '10',
  extra: '5',
  shown: false,
  ...over,
});

describe('who may have bars', () => {
  test('the game master for any token, and a person for the token they carry', () => {
    expect(mayAdjustToken(aldara(), 'gm', true)).toBe(true);
    expect(mayAdjustToken(aldara(), 'u1', false)).toBe(true);
    expect(mayAdjustToken(aldara(), 'u2', false)).toBe(false);
    expect(mayAdjustToken(boardToken({ ownerId: null }), 'u2', false)).toBe(false);
  });
});

describe('isBarStep', () => {
  test('is true for the steps of a bar and false for anything else', () => {
    expect(isBarStep({ bar: 'spend', place: 0 })).toBe(true);
    expect(isBarStep({ hp: 'set' })).toBe(false);
    expect(isBarStep('bars')).toBe(false);
    expect(isBarStep(null)).toBe(false);
  });
});

describe('the entries of the bars', () => {
  test('the menu says Barras and leads to the list', () => {
    expect(barsEntry).toStrictEqual({
      id: 'bars',
      label: 'Barras',
      command: { kind: 'step', step: 'bars' },
    });
  });

  test('the list has an entry for each place: the bar, or the way to add one', () => {
    const entries = barsListEntries(aldara());
    expect(entries).toStrictEqual([
      {
        id: 'bar-0',
        label: 'Fuerza: 9/10 (+5)',
        command: { kind: 'step', step: { bar: 'open', place: 0 } },
      },
      {
        id: 'bar-1',
        label: 'Añadir la barra 2',
        command: { kind: 'step', step: { bar: 'edit', place: 1 } },
      },
      {
        id: 'bar-2',
        label: 'Magia: 3/3',
        command: { kind: 'step', step: { bar: 'open', place: 2 } },
      },
    ]);
  });

  test('a bar is spent, recovered, written again or taken away, saying so', () => {
    const entries = barEntries(aldara(), 0);
    expect(entries.map((entry) => [entry.id, entry.label])).toStrictEqual([
      ['bar-spend', 'Gastar'],
      ['bar-recover', 'Recuperar'],
      ['bar-edit', 'Editar'],
      ['bar-clear', 'Quitar la barra'],
    ]);
    expect(entries[0]?.command).toStrictEqual({ kind: 'step', step: { bar: 'spend', place: 0 } });
    expect(entries[1]?.command).toStrictEqual({ kind: 'step', step: { bar: 'recover', place: 0 } });
    expect(entries[2]?.command).toStrictEqual({ kind: 'step', step: { bar: 'edit', place: 0 } });
    expect(entries[3]?.command).toStrictEqual({
      kind: 'bars',
      bars: [null, null, magia],
      done: '«Fuerza» ya no es una barra de «Aldara».',
    });
  });

  test('a place with no bar offers nothing to do with it', () => {
    expect(barEntries(aldara(), 1)).toStrictEqual([]);
  });
});

describe('entriesOf with the bars', () => {
  test('the game master has them in the menu of any token but scenery, and reaches the list and each bar', () => {
    const token = aldara();
    expect(ids(rootEntries(token, []))).toContain('bars');
    expect(ids(rootEntries(boardToken({ side: 'ambient' }), []))).not.toContain('bars');
    expect(ids(entriesOf('bars', token, [], [], true, 'gm'))).toStrictEqual([
      'bar-0',
      'bar-1',
      'bar-2',
    ]);
    expect(ids(entriesOf({ bar: 'open', place: 0 }, token, [], [], true, 'gm'))).toStrictEqual([
      'bar-spend',
      'bar-recover',
      'bar-edit',
      'bar-clear',
    ]);
  });

  test('a person has them for the token they carry, beside the sheet, and nobody else', () => {
    expect(ids(entriesOf('root', aldara(), [], [], false, 'u1'))).toStrictEqual([
      'sheet',
      'bars',
      'border',
    ]);
    expect(ids(entriesOf('root', aldara(), [], [], false, 'u2'))).toStrictEqual(['sheet']);
    expect(ids(entriesOf('bars', aldara(), [], [], false, 'u1'))).toStrictEqual([
      'bar-0',
      'bar-1',
      'bar-2',
    ]);
    expect(entriesOf('bars', aldara(), [], [], false, 'u2')).toStrictEqual([]);
    expect(ids(entriesOf({ bar: 'open', place: 2 }, aldara(), [], [], false, 'u1'))).toContain(
      'bar-spend',
    );
    expect(entriesOf({ bar: 'open', place: 2 }, aldara(), [], [], false, 'u2')).toStrictEqual([]);
  });

  test('the steps that ask for a number or a bar have no entries', () => {
    for (const bar of ['spend', 'recover', 'edit'] as const) {
      expect(entriesOf({ bar, place: 0 }, aldara(), [], [], true, 'gm')).toStrictEqual([]);
    }
  });
});

describe('barAmountFormOf', () => {
  test('asks what is spent, or what is recovered, of the bar in a place', () => {
    expect(barAmountFormOf(aldara(), { bar: 'spend', place: 0 }, null)).toStrictEqual({
      key: 'bar-spend-0',
      title: 'Fuerza de Aldara',
      ask: 'Cuánto se gasta',
      withMax: false,
      amount: '',
      max: '',
      error: null,
    });
    expect(barAmountFormOf(aldara(), { bar: 'recover', place: 2 }, 'mal')).toStrictEqual({
      key: 'bar-recover-2',
      title: 'Magia de Aldara',
      ask: 'Cuánto se recupera',
      withMax: false,
      amount: '',
      max: '',
      error: 'mal',
    });
  });

  test.each([
    ['a step that is not about a bar', 'root'],
    ['a step of the hit points', { hp: 'set' }],
    ['the step of writing a bar', { bar: 'edit', place: 0 }],
    ['the step of one bar', { bar: 'open', place: 0 }],
    ['a place with no bar', { bar: 'spend', place: 1 }],
  ])('is nothing at %s', (_name, step) => {
    expect(barAmountFormOf(aldara(), step, null)).toBeNull();
  });
});

describe('barAmountCommand', () => {
  const spend = (amount: string, bars = [fuerza, null, magia]) =>
    barAmountCommand(aldara(bars), { bar: 'spend', place: 0 }, { amount });
  const recover = (amount: string) =>
    barAmountCommand(aldara(), { bar: 'recover', place: 0 }, { amount });

  test('spends the extra first, then what is left, and says what is left', () => {
    expect(spend('3')).toStrictEqual({
      kind: 'bars',
      bars: [{ ...fuerza, extra: 2 }, null, magia],
      done: '«Fuerza» de «Aldara» queda en 6/10 (+2).',
    });
    expect(spend('7')).toStrictEqual({
      kind: 'bars',
      bars: [{ ...fuerza, extra: 0, current: 2 }, null, magia],
      done: '«Fuerza» de «Aldara» queda en 2/10.',
    });
  });

  test('recovers up to the maximum and leaves the extra as it is', () => {
    expect(recover('3')).toStrictEqual({
      kind: 'bars',
      bars: [{ ...fuerza, current: 7 }, null, magia],
      done: '«Fuerza» de «Aldara» queda en 12/10 (+5).',
    });
    expect(recover('50')).toMatchObject({ bars: [{ current: 10, extra: 5 }, null, magia] });
  });

  test('changes nothing when the bar is as it would be', () => {
    expect(spend('5', [{ ...fuerza, current: 0, extra: 0 }, null, magia])).toBeNull();
    expect(
      barAmountCommand(
        aldara([{ ...fuerza, current: 10 }, null, magia]),
        { bar: 'recover', place: 0 },
        { amount: '4' },
      ),
    ).toBeNull();
  });

  test('spends an amount of 1', () => {
    expect(spend('1')).toMatchObject({ bars: [{ current: 4, extra: 4 }, null, magia] });
  });

  test.each(['', 'x', '0', '-3', '2.5', '12345'])('asks again for %j', (amount) => {
    expect(spend(amount)).toStrictEqual({ kind: 'invalid', message: HP_AMOUNT_MESSAGE });
  });

  test('changes nothing for a bar that is no longer there', () => {
    expect(barAmountCommand(aldara(), { bar: 'spend', place: 1 }, { amount: '3' })).toBeNull();
  });
});

describe('barFormOf', () => {
  test('starts with the bar that is in the place, as text', () => {
    expect(barFormOf(aldara(), { bar: 'edit', place: 0 }, null)).toStrictEqual({
      key: 'bar-edit-0',
      title: 'Barra 1 de Aldara',
      ask: 'Barra 1',
      name: 'Fuerza',
      current: '4',
      max: '10',
      extra: '5',
      shown: false,
      error: null,
    });
    expect(barFormOf(aldara(), { bar: 'edit', place: 2 }, 'mal')).toMatchObject({
      name: 'Magia',
      shown: true,
      error: 'mal',
    });
  });

  test('starts empty for a place with no bar, and the bar is not shown to the table', () => {
    expect(barFormOf(aldara(), { bar: 'edit', place: 1 }, null)).toStrictEqual({
      key: 'bar-edit-1',
      title: 'Barra 2 de Aldara',
      ask: 'Barra 2',
      name: '',
      current: '',
      max: '',
      extra: '',
      shown: false,
      error: null,
    });
  });

  test.each([
    ['a step that is not about a bar', 'root'],
    ['a step of the hit points', { hp: 'set' }],
    ['the step of spending', { bar: 'spend', place: 0 }],
  ])('is nothing at %s', (_name, step) => {
    expect(barFormOf(aldara(), step, null)).toBeNull();
  });
});

describe('barEditCommand', () => {
  const edit = (over: Partial<TypedBar>, place = 1) =>
    barEditCommand(aldara(), { bar: 'edit', place }, typed(over));

  test('writes the bar in a place that had none, and says what it holds', () => {
    expect(edit({ name: 'Rabia', current: '2', max: '6', extra: '1', shown: true })).toStrictEqual({
      kind: 'bars',
      bars: [fuerza, { name: 'Rabia', current: 2, max: 6, extra: 1, shown: true }, magia],
      done: '«Rabia» de «Aldara» queda en 3/6 (+1).',
    });
  });

  test('writes over the bar of a place', () => {
    expect(edit({ name: 'Furia', max: '12' }, 0)).toMatchObject({
      bars: [{ name: 'Furia', current: 4, max: 12, extra: 5, shown: false }, null, magia],
    });
  });

  test('leaves what is left at the maximum when empty, and the extra at none', () => {
    expect(edit({ current: '', extra: '', max: '8' })).toMatchObject({
      bars: [fuerza, { current: 8, max: 8, extra: 0 }, magia],
    });
    expect(edit({ current: '  ', extra: ' ', max: '8' })).toMatchObject({
      bars: [fuerza, { current: 8, max: 8, extra: 0 }, magia],
    });
  });

  test('takes the spaces off the name and accepts one of the most characters', () => {
    expect(edit({ name: '  Rabia  ' })).toMatchObject({ bars: [fuerza, { name: 'Rabia' }, magia] });
    expect(edit({ name: 'a'.repeat(20) })).toMatchObject({
      bars: [fuerza, { name: 'a'.repeat(20) }, magia],
    });
  });

  test.each([
    ['no name', { name: '' }],
    ['a name of spaces', { name: '   ' }],
    ['a name that is too long', { name: 'a'.repeat(21) }],
  ])('asks again for %s', (_name, over) => {
    expect(edit(over)).toStrictEqual({ kind: 'invalid', message: BAR_NAME_MESSAGE });
  });

  test.each([
    ['no maximum', { max: '' }],
    ['a maximum of 0', { max: '0', current: '0' }],
    ['a maximum that is no number', { max: 'x' }],
    ['a maximum with decimals', { max: '2.5' }],
    ['a maximum that is too big', { max: '10000' }],
    ['what is left over the maximum', { max: '10', current: '11' }],
    ['what is left that is no number', { current: 'x' }],
    ['an extra that is no number', { extra: 'x' }],
    ['a negative extra', { extra: '-1' }],
  ])('asks again for %s', (_name, over) => {
    expect(edit(over)).toStrictEqual({ kind: 'invalid', message: BAR_NUMBERS_MESSAGE });
  });

  test('accepts a name of one character', () => {
    expect(edit({ name: 'K' })).toMatchObject({ bars: [fuerza, { name: 'K' }, magia] });
  });

  test('accepts the limits: what is left of 0 and the same as the maximum, an extra of 9999', () => {
    expect(edit({ current: '0', max: '1', extra: '9999' })).toMatchObject({
      bars: [fuerza, { current: 0, max: 1, extra: 9999 }, magia],
    });
    expect(edit({ current: '9999', max: '9999' })).toMatchObject({
      bars: [fuerza, { current: 9999, max: 9999 }, magia],
    });
  });

  test('changes nothing when the bar is as it was', () => {
    expect(barEditCommand(aldara(), { bar: 'edit', place: 0 }, typed())).toBeNull();
  });

  test('changes a bar that is only shown to the table now', () => {
    expect(
      barEditCommand(aldara(), { bar: 'edit', place: 0 }, typed({ shown: true })),
    ).toMatchObject({ bars: [{ ...fuerza, shown: true }, null, magia] });
  });
});
