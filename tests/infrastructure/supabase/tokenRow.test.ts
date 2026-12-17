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
