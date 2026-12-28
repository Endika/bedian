import { describe, expect, test } from 'vitest';
import {
  type StoredTokenRow,
  toToken,
  toTokenRow,
  toTokens,
} from '../../../src/infrastructure/supabase/tokenRow';
import { storedToken } from '../../fakes/storedToken';

const row = (over: Partial<StoredTokenRow> = {}) =>
  storedToken({ side: 'foe', label: 'Araña', visible_to_party: false, ...over });

test('the tokens of a board are read in one order, whichever the database gives', () => {
  const rows = ['b', 'c', 'a'].map((id) => row({ id }));
  const idsOf = (some: StoredTokenRow[]) => toTokens(some).map(({ id }) => id);
  expect(idsOf(rows)).toStrictEqual(['a', 'b', 'c']);
  expect(idsOf([...rows].reverse())).toStrictEqual(['a', 'b', 'c']);
});

describe('the creature of a token', () => {
  test('is read from its row', () => {
    expect(toToken(row({ monster_id: 'giant-spider' })).monsterId).toBe('giant-spider');
    expect(toToken(row({ monster_id: null })).monsterId).toBeNull();
  });

  test('stays with the token whose row is a disguise: the secret changes the face and nothing else', () => {
    const disguised = toToken({
      ...row({ monster_id: 'doppelganger', label: 'Posadera', side: 'neutral' }),
      token_secrets: {
        copy_of: null,
        real_label: 'Doppelganger',
        real_side: 'foe',
        cover_portrait: null,
      },
    });
    expect(disguised).toMatchObject({ monsterId: 'doppelganger', label: 'Doppelganger' });
  });

  test('a disguise shows the face it was given, or none', () => {
    const wearing = (portrait: string | null) =>
      toToken({
        ...row({ label: 'Posadera', side: 'neutral' }),
        token_secrets: {
          copy_of: null,
          real_label: 'Doppelganger',
          real_side: 'foe',
          cover_portrait: portrait,
        },
      }).cover;
    const cover = { label: 'Posadera', side: 'neutral' };
    expect(wearing(null)).toStrictEqual({ ...cover, portrait: null });
    expect(wearing('gente-tabernera')).toStrictEqual({ ...cover, portrait: 'gente-tabernera' });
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
});

describe('the bars of a token', () => {
  const bars = [null, { name: 'Magia', current: 2, max: 3, extra: 1, shown: false }, null];

  test('are read from its row', () => {
    expect(toToken(row({ bars })).bars).toStrictEqual(bars);
  });
});

describe('how hard a token is to notice', () => {
  test('is read from its row, and is none when the row has none', () => {
    expect(toToken(row({ notice_dc: 14 })).noticeDc).toBe(14);
    expect(toToken(row({ notice_dc: null })).noticeDc).toBeNull();
  });
});

describe('the border colour of a token', () => {
  test('is read from its row', () => {
    expect(toToken(row({ border_color: '#12ab9f' })).borderColor).toBe('#12ab9f');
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
});

describe('the portrait of a token made from a monster', () => {
  test('is the illustration of the monster when it has one', () => {
    expect(toToken(row({ monster_id: 'owlbear' })).defaultPortrait).toBe('creature:owlbear');
  });

  test('is none for a monster without illustration, and a character keeps its own stock portrait', () => {
    expect(toToken(row({ monster_id: 'unknown' })).defaultPortrait).toBeNull();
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

test('a background character wears the portrait of its script, if there is one', () => {
  const wears = (ambient_script: string) => toToken(row({ side: 'ambient', ambient_script }));
  expect(wears('cantante-de-taberna').defaultPortrait).toBe('gente-juglar');
  expect(wears('zorro-curioso').defaultPortrait).toBe('creature:fox');
  expect(wears('nobody').defaultPortrait).toBeNull();
});

describe('the portrait of a person a token was given', () => {
  const given = (over: object = {}) => toToken(row({ portrait: 'gente-nina', ...over }));

  test('is worn before the picture of what it is made from, and kept when it is written', () => {
    expect(given().defaultPortrait).toBe('gente-nina');
    expect(given({ monster_id: 'owlbear' }).defaultPortrait).toBe('gente-nina');
    expect(toTokenRow(given()).portrait).toBe('gente-nina');
  });

  test('is not made up of the picture of a creature, nor when there is none', () => {
    expect(toTokenRow(toToken(row({ monster_id: 'owlbear' }))).portrait).toBeNull();
    expect(toTokenRow(toToken(row())).portrait).toBeNull();
  });
});
