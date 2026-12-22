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

  test.each([
    ['the picture kept with it', { cover_portrait: 'gente-tabernera' }, 'gente-tabernera'],
    ['none when it was given none', { cover_portrait: null }, null],
    ['none in a database that keeps no pictures yet', {}, null],
  ])('a disguise shows %s', (_name, kept, portrait) => {
    const token = toToken({
      ...row({ label: 'Posadera', side: 'neutral' }),
      token_secrets: { copy_of: null, real_label: 'Doppelganger', real_side: 'foe', ...kept },
    });
    expect(token.cover).toStrictEqual({ label: 'Posadera', side: 'neutral', portrait });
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

describe('how hard a token is to notice', () => {
  test('is read from its row, and is none when the row has none or the database has no such column yet', () => {
    expect(toToken(row({ notice_dc: 14 })).noticeDc).toBe(14);
    expect(toToken(row({ notice_dc: null })).noticeDc).toBeNull();
    expect(toToken(row()).noticeDc).toBeNull();
  });

  test('is written to its row, and a token with none writes none', () => {
    expect(toTokenRow(boardToken({ noticeDc: 14 })).notice_dc).toBe(14);
    expect(toTokenRow(boardToken()).notice_dc).toBeNull();
  });
});

describe('the border colour of a token', () => {
  test('is read from its row', () => {
    expect(toToken(row({ border_color: '#12ab9f' })).borderColor).toBe('#12ab9f');
  });

  test('is none in a row of a database that has no such column yet, or when the row has none', () => {
    expect(toToken(row()).borderColor).toBeNull();
    expect(toToken(row({ border_color: null })).borderColor).toBeNull();
  });

  test('is written to its row, and a token with none writes none', () => {
    expect(toTokenRow(boardToken({ borderColor: '#12ab9f' })).border_color).toBe('#12ab9f');
    expect(toTokenRow(boardToken()).border_color).toBeNull();
  });

  test('the portrait is the one of its character, so the row of a token does not keep it', () => {
    expect(toToken(row({ characters: { portrait_asset_id: 'asset-1' } })).portraitAssetId).toBe(
      'asset-1',
    );
    expect(toToken(row({ characters: { portrait_asset_id: null } })).portraitAssetId).toBeNull();
    expect(toToken(row({ characters: null })).portraitAssetId).toBeNull();
    expect(toToken(row()).portraitAssetId).toBeNull();
    expect(toTokenRow(boardToken({ portraitAssetId: 'asset-1' }))).not.toHaveProperty(
      'portrait_asset_id',
    );
  });
});

describe('the conditions and death saves of a token', () => {
  test('are read from its row', () => {
    expect(
      toToken(
        row({
          conditions: ['prone'],
          exhaustion: 3,
          death_successes: 1,
          death_failures: 2,
          stable: true,
        }),
      ),
    ).toMatchObject({
      conditions: ['prone'],
      exhaustion: 3,
      deathSaves: { successes: 1, failures: 2, stable: true },
    });
  });

  test('are none in a row of a database that has no such columns yet', () => {
    expect(toToken(row())).toMatchObject({
      conditions: [],
      exhaustion: 0,
      deathSaves: { successes: 0, failures: 0, stable: false },
    });
  });

  test('are written to its row', () => {
    expect(
      toTokenRow(
        boardToken({
          conditions: ['prone'],
          exhaustion: 3,
          deathSaves: { successes: 1, failures: 2, stable: true },
        }),
      ),
    ).toMatchObject({
      conditions: ['prone'],
      exhaustion: 3,
      death_successes: 1,
      death_failures: 2,
      stable: true,
    });
  });

  test('a token with none writes none', () => {
    expect(toTokenRow(boardToken())).toMatchObject({
      conditions: [],
      exhaustion: 0,
      death_successes: 0,
      death_failures: 0,
      stable: false,
    });
  });
});

describe('the stock portrait of a token', () => {
  const look = (species_id: string | null, gender: string | null, class_id: string | null) =>
    toToken(row({ characters: { portrait_asset_id: null, species_id, gender, class_id } }))
      .defaultPortrait;

  test('is the one of the species, gender and first class of its character', () => {
    expect(look('elf', 'feminine', 'wizard')).toBe('elfo-f-magico');
    expect(look('dwarf', 'masculine', 'cleric')).toBe('enano-m-sagrado');
  });

  test('reads a gender it does not know as neutral, and a missing class as a fighter', () => {
    expect(look('orc', 'other', null)).toBe('orco-nb-combatiente');
  });

  test('is none for a token that is no character, or whose species has none', () => {
    expect(look('homebrew', 'feminine', 'wizard')).toBeNull();
    expect(look(null, null, null)).toBeNull();
    expect(toToken(row({ characters: null })).defaultPortrait).toBeNull();
    expect(toToken(row()).defaultPortrait).toBeNull();
  });
});

describe('the portrait of a token made from a monster', () => {
  test('is the illustration of the monster when it has one', () => {
    expect(toToken(row({ monster_id: 'owlbear' })).defaultPortrait).toBe('creature:owlbear');
  });

  test('is none for a monster without illustration, and a character keeps its own stock portrait', () => {
    expect(toToken(row({ monster_id: 'aboleth' })).defaultPortrait).toBeNull();
    const character = {
      portrait_asset_id: null,
      species_id: 'elf',
      gender: 'feminine',
      class_id: 'wizard',
    };
    expect(toToken(row({ monster_id: 'owlbear', characters: character })).defaultPortrait).toBe(
      'elfo-f-magico',
    );
  });
});
