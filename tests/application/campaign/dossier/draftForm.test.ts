import { describe, expect, test } from 'vitest';
import type { Seat } from '../../../../src/application/campaign/CampaignSeats';
import {
  checkDraft,
  type DraftForm,
  defaultParty,
  SUGGESTIONS,
  withCount,
  withLevel,
} from '../../../../src/application/campaign/dossier/draftForm';
import type { CharacterSummary } from '../../../../src/application/character/CharacterRepository';

const seat = (characterId: string | null, spare?: string): Seat => ({
  id: `seat-${characterId}`,
  controller: 'player',
  position: 1,
  userId: null,
  displayName: null,
  characters: [
    ...(spare ? [{ id: spare, name: spare, principal: false }] : []),
    ...(characterId ? [{ id: characterId, name: characterId, principal: true }] : []),
  ],
  isMe: false,
});

const character = (id: string, ...levels: number[]): CharacterSummary => ({
  id,
  name: id,
  profileId: 'srd-5.2',
  classes: levels.map((level, index) => ({ classId: `class-${index}`, level })),
  speciesId: 'human',
  backgroundId: 'sage',
  grammaticalGender: 'neutral',
  updatedAt: '2026-12-14T10:00:00Z',
  portraitAssetId: null,
});

const form = (over: Partial<DraftForm> = {}): DraftForm => ({
  count: '2',
  levels: ['1', '3'],
  ...over,
});

describe('SUGGESTIONS', () => {
  test('offers three ideas', () => {
    expect(SUGGESTIONS).toStrictEqual([
      'Aventura corta de 2 horas en un pantano',
      'Misterio en un monasterio en la nieve',
      'Rescate en una mina abandonada',
    ]);
  });
});

describe('defaultParty', () => {
  test('a lone player of level 1 when there are no seats', () => {
    expect(defaultParty([], [])).toStrictEqual({ count: '1', levels: ['1'] });
  });

  test('one player for each seat, at the level of the character that is readable', () => {
    const seats = [seat('a'), seat('b'), seat(null), seat('gone')];
    const mine = [character('a', 3, 2), character('b', 1)];
    expect(defaultParty(seats, mine)).toStrictEqual({
      count: '4',
      levels: ['5', '1', '1', '1'],
    });
  });

  test('takes the level of the principal, not of a spare', () => {
    const mine = [character('a', 3), character('spare', 9)];
    expect(defaultParty([seat('a', 'spare')], mine).levels).toStrictEqual(['3']);
  });

  test('a level never goes past the highest or under 1', () => {
    const mine = [character('a', 15, 15), character('b')];
    expect(defaultParty([seat('a'), seat('b')], mine).levels).toStrictEqual(['20', '1']);
  });

  test('no more players than a table may have', () => {
    const seats = Array.from({ length: 14 }, () => seat(null));
    expect(defaultParty(seats, [])).toMatchObject({ count: '12' });
    expect(defaultParty(seats, []).levels).toHaveLength(12);
  });
});

describe('editing the form', () => {
  test('withCount shrinks the levels', () => {
    expect(withCount(form(), '1')).toStrictEqual(form({ count: '1', levels: ['1'] }));
  });

  test('withCount grows them with the level of the last player', () => {
    expect(withCount(form(), '4')).toStrictEqual(
      form({ count: '4', levels: ['1', '3', '3', '3'] }),
    );
  });

  test('withCount grows from the last of several levels', () => {
    expect(withCount(form({ count: '3', levels: ['1', '2', '5'] }), '4').levels).toStrictEqual([
      '1',
      '2',
      '5',
      '5',
    ]);
  });

  test('withCount reads a count with spaces around it', () => {
    expect(withCount(form(), ' 3 ')).toStrictEqual(form({ count: ' 3 ', levels: ['1', '3', '3'] }));
  });

  test('withCount grows from nothing with level 1', () => {
    expect(withCount(form({ levels: [] }), '2').levels).toStrictEqual(['1', '1']);
  });

  test.each(['', '0', '13', 'x', '2.5', '-1'])('withCount keeps the levels for "%s"', (count) => {
    expect(withCount(form(), count)).toStrictEqual(form({ count }));
  });

  test('withLevel changes only that player', () => {
    expect(withLevel(form(), 1, '7')).toStrictEqual(form({ levels: ['1', '7'] }));
  });
});

describe('checkDraft', () => {
  test('gives the request trimmed and the party as numbers', () => {
    expect(checkDraft('  Un pantano  ', form())).toStrictEqual({
      ok: true,
      value: { request: 'Un pantano', players: { count: 2, levels: [1, 3] } },
    });
  });

  test('accepts a request of exactly 500 characters, counted as people count them', () => {
    expect(checkDraft('a'.repeat(500), form()).ok).toBe(true);
    expect(checkDraft('🐉'.repeat(500), form()).ok).toBe(true);
  });

  test('takes a blank request when it is optional, but not one that is wrong', () => {
    const checked = checkDraft('  ', form(), true);
    expect(checked.ok && checked.value.request).toBe('');
    expect(checkDraft('a'.repeat(501), form(), true).ok).toBe(false);
  });

  test('refuses a blank request', () => {
    expect(checkDraft('  ', form())).toStrictEqual({
      ok: false,
      issue: { field: 'request', message: 'Cuéntale al máster qué aventura quieres.' },
    });
  });

  test('refuses a request of 501 characters', () => {
    expect(checkDraft('a'.repeat(501), form())).toStrictEqual({
      ok: false,
      issue: {
        field: 'request',
        message: 'La petición se pasa de 500 caracteres: acórtala.',
      },
    });
  });

  test('refuses control characters', () => {
    expect(checkDraft('a\u0000b', form())).toStrictEqual({
      ok: false,
      issue: { field: 'request', message: 'La petición lleva caracteres que no se admiten.' },
    });
  });

  test.each(['', '0', '13', 'x'])('refuses the count "%s"', (count) => {
    expect(checkDraft('Un pantano', form({ count }))).toStrictEqual({
      ok: false,
      issue: { field: 'count', message: 'Indica entre 1 y 12 jugadores.' },
    });
  });

  test.each([['0'], ['21'], [''], ['x'], ['1.5']])('refuses the level "%s"', (level) => {
    expect(checkDraft('Un pantano', form({ levels: ['1', level] }))).toStrictEqual({
      ok: false,
      issue: { field: 'level', index: 1, message: 'El nivel del jugador 2 va de 1 a 20.' },
    });
  });

  test('accepts the levels 1 and 20 and a count of 1 and 12', () => {
    expect(checkDraft('Un pantano', form({ count: '1', levels: ['20'] })).ok).toBe(true);
    expect(checkDraft('Un pantano', form({ levels: ['1', '20'] })).ok).toBe(true);
    const twelve = Array.from({ length: 12 }, () => '1');
    expect(checkDraft('Un pantano', form({ count: '12', levels: twelve })).ok).toBe(true);
  });

  test('reports the request before the count and the count before the levels', () => {
    const all = form({ count: 'x', levels: ['0'] });
    expect(checkDraft('', all)).toMatchObject({ issue: { field: 'request' } });
    expect(checkDraft('a', all)).toMatchObject({ issue: { field: 'count' } });
    expect(checkDraft('a', { ...all, count: '1' })).toMatchObject({
      issue: { field: 'level', index: 0 },
    });
  });
});
