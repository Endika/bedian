import { describe, expect, test } from 'vitest';
import {
  type StoredTokenRow,
  toToken,
  toTokenRow,
} from '../../../src/infrastructure/supabase/tokenRow';
import { boardToken } from '../../server/board/boardFixtures';

const row = (overrides: Partial<StoredTokenRow> = {}): StoredTokenRow => ({
  id: 't1',
  side: 'foe',
  owner_id: null,
  character_id: null,
  x: 1,
  y: 2,
  size: 1,
  category: 'medium',
  label: 'Araña',
  ambient_script: null,
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: false,
  hidden: false,
  ...overrides,
});

describe('the creature of a token', () => {
  test('is read from its row', () => {
    expect(toToken(row({ monster_id: 'giant-spider' })).monsterId).toBe('giant-spider');
    expect(toToken(row({ monster_id: null })).monsterId).toBeNull();
  });

  test('is none in a row of a database that has no such column yet', () => {
    expect(toToken(row()).monsterId).toBeNull();
  });

  test('is written to its row, and a generic token writes none', () => {
    expect(toTokenRow(boardToken({ monsterId: 'giant-spider' })).monster_id).toBe('giant-spider');
    expect(toTokenRow(boardToken()).monster_id).toBeNull();
  });

  test('stays with the token whose row is a disguise: the secret changes the face and nothing else', () => {
    const disguised = toToken({
      ...row({ monster_id: 'doppelganger', label: 'Posadera', side: 'neutral' }),
      token_secrets: { copy_of: null, real_label: 'Doppelganger', real_side: 'foe' },
    });
    expect(disguised).toMatchObject({ monsterId: 'doppelganger', label: 'Doppelganger' });
  });
});

describe('the hit points of a token', () => {
  test('are read from its row, and the state is left for the projection to say', () => {
    expect(toToken(row({ hp_current: 4, hp_max: 11 }))).toMatchObject({
      hpCurrent: 4,
      hpMax: 11,
      hpState: null,
    });
    expect(toToken(row({ hp_current: null, hp_max: null }))).toMatchObject({
      hpCurrent: null,
      hpMax: null,
    });
  });

  test('are none in a row of a database that has no such columns yet', () => {
    expect(toToken(row())).toMatchObject({ hpCurrent: null, hpMax: null, hpState: null });
  });

  test('are written to its row, and a token with none writes none', () => {
    expect(toTokenRow(boardToken({ hpCurrent: -2, hpMax: 9 }))).toMatchObject({
      hp_current: -2,
      hp_max: 9,
    });
    expect(toTokenRow(boardToken())).toMatchObject({ hp_current: null, hp_max: null });
  });
});

describe('the bars of a token', () => {
  const bars = [null, { name: 'Magia', current: 2, max: 3, extra: 1, shown: false }, null];

  test('are read from its row', () => {
    expect(toToken(row({ bars })).bars).toStrictEqual(bars);
  });

  test('are none in a row of a database that has no such column yet', () => {
    expect(toToken(row()).bars).toStrictEqual([null, null, null]);
  });

  test('are written to its row', () => {
    expect(toTokenRow(boardToken({ bars })).bars).toStrictEqual(bars);
    expect(toTokenRow(boardToken()).bars).toStrictEqual([null, null, null]);
  });
});
