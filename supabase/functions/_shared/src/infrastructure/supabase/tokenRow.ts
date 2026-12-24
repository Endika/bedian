// Generated from src/infrastructure/supabase/tokenRow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AMBIENT_PORTRAITS } from '../../content/ambient/portraits.ts';
import { ILLUSTRATED_CREATURES } from '../../content/creatures/images.ts';
import { type BoardToken, shownFace } from '../../domain/board/BoardToken.ts';
import { creatureStockName } from '../../domain/board/creaturePortrait.ts';
import type { SizeCategory, TokenSide } from '../../domain/board/GridMap.ts';
import { givenPortraitOf } from '../../domain/board/peoplePortraits.ts';
import { NO_BARS, type TokenBars } from '../../domain/board/tokenBars.ts';
import { NO_CONDITIONS } from '../../domain/board/tokenConditions.ts';
import type { GrammaticalGender } from '../../domain/character/Character.ts';
import { defaultPortraitKey } from '../../domain/character/defaultPortrait.ts';

const GENDERS: readonly GrammaticalGender[] = ['feminine', 'masculine', 'neutral'];

export type TokenRow = {
  id: string;
  side: TokenSide;
  owner_id: string | null;
  character_id: string | null;
  x: number;
  y: number;
  size: number;
  category: SizeCategory;
  label: string;
  ambient_script: string | null;
  /** Absent in a row of a database that does not have the column yet. */
  monster_id?: string | null;
  /** The portrait of a person the token was given. Absent in a row of a database that does not have the column yet. */
  portrait?: string | null;
  speed_feet: number;
  darkvision_feet: number;
  light: Record<string, unknown> | null;
  visible_to_party: boolean;
  hidden: boolean;
  /** Absent in a row of a database that does not have the columns yet. */
  hp_current?: number | null;
  hp_max?: number | null;
  /** Absent in a row of a database that does not have the column yet. */
  bars?: TokenBars;
  /** Absent in a row of a database that does not have the column yet. */
  border_color?: string | null;
  /** Absent in a row of a database that does not have the column yet. */
  notice_dc?: number | null;
  /** Absent in a row of a database that does not have the columns yet. */
  conditions?: string[];
  exhaustion?: number;
  death_successes?: number;
  death_failures?: number;
  stable?: boolean;
};

/** What `public.token_secrets` keeps of a token: only the server reads it, never the web. */
export type SecretRow = {
  copy_of: string | null;
  real_label: string | null;
  real_side: TokenCoverSide | null;
  /** Absent in a row of a database that does not have the column yet. */
  cover_portrait?: string | null;
};

type TokenCoverSide = NonNullable<BoardToken['cover']>['side'];

/**
 * What the character of a token keeps that the token wears: its portrait, and the species, gender and first class
 * that pick its stock portrait, read from the sheet by path so that the sheet itself is not sent.
 */
export type CharacterLook = {
  portrait_asset_id: string | null;
  species_id?: string | null;
  gender?: string | null;
  class_id?: string | null;
};

/**
 * A row of `public.tokens` read by the server, with the secret that goes with it if there is one and the
 * portrait of its character, the only place a portrait is kept.
 */
export type StoredTokenRow = TokenRow & {
  token_secrets?: SecretRow | null;
  characters?: CharacterLook | null;
};

/** The columns the server reads of a token: the row, its secret, which players never read, and the portrait of its character. */
export const TOKEN_COLUMNS =
  '*, token_secrets!token_secrets_token_id_fkey(*), characters!tokens_character_id_fkey(portrait_asset_id, species_id:data->>speciesId, gender:data->>grammaticalGender, class_id:data->classes->0->>classId)';

/** A token as the server writes it: the row, and the secret that goes in its own table. */
export type TokenWrite = TokenRow & { copy_of: string | null };

const ILLUSTRATED = new Set(ILLUSTRATED_CREATURES);

const illustrationOf = (monsterId: string | null | undefined): string | null =>
  monsterId && ILLUSTRATED.has(monsterId) ? creatureStockName(monsterId) : null;

const stockPortraitOf = (look: CharacterLook | null | undefined): string | null =>
  look?.species_id
    ? defaultPortraitKey({
        speciesId: look.species_id,
        gender: GENDERS.find((gender) => gender === look.gender) ?? null,
        classId: look.class_id ?? null,
      })
    : null;

/**
 * The token a row of `public.tokens` and its secret stand for. The row holds what the group is shown:
 * for a disguised token that is the cover, and the truth is the one of its secret.
 */
export const toToken = (row: StoredTokenRow): BoardToken => {
  const secret = row.token_secrets;
  const token: BoardToken = {
    id: row.id,
    side: row.side,
    ownerId: row.owner_id,
    characterId: row.character_id,
    x: row.x,
    y: row.y,
    size: row.size,
    category: row.category,
    label: row.label,
    ambientScript: row.ambient_script,
    monsterId: row.monster_id ?? null,
    speedFeet: row.speed_feet,
    darkvisionFeet: row.darkvision_feet,
    light: row.light,
    visibleToParty: row.visible_to_party,
    hidden: row.hidden,
    noticeDc: row.notice_dc ?? null,
    hpCurrent: row.hp_current ?? null,
    hpMax: row.hp_max ?? null,
    hpState: null,
    bars: row.bars ?? NO_BARS,
    borderColor: row.border_color ?? null,
    portraitAssetId: row.characters?.portrait_asset_id ?? null,
    defaultPortrait:
      stockPortraitOf(row.characters) ??
      row.portrait ??
      illustrationOf(row.monster_id) ??
      AMBIENT_PORTRAITS.get(row.ambient_script ?? '') ??
      null,
    conditions: row.conditions ?? NO_CONDITIONS,
    exhaustion: row.exhaustion ?? 0,
    deathSaves: {
      successes: row.death_successes ?? 0,
      failures: row.death_failures ?? 0,
      stable: row.stable ?? false,
    },
    copyOf: secret?.copy_of ?? null,
    cover: null,
  };
  return secret?.real_label && secret.real_side
    ? {
        ...token,
        label: secret.real_label,
        side: secret.real_side,
        cover: {
          label: row.label,
          side: row.side as TokenCoverSide,
          portrait: secret.cover_portrait ?? null,
        },
      }
    : token;
};

/**
 * The row of `public.tokens` a token is stored as, without the board it belongs to, and its secret.
 * The row is what players read, so it holds the face the group is shown, never the truth of a disguise.
 */
export const toTokenRow = (token: BoardToken): TokenWrite => ({
  id: token.id,
  ...shownFace(token),
  owner_id: token.ownerId,
  character_id: token.characterId,
  x: token.x,
  y: token.y,
  size: token.size,
  category: token.category,
  ambient_script: token.ambientScript,
  monster_id: token.monsterId,
  portrait: givenPortraitOf(token.defaultPortrait),
  speed_feet: token.speedFeet,
  darkvision_feet: token.darkvisionFeet,
  light: token.light as TokenRow['light'],
  visible_to_party: token.visibleToParty,
  hidden: token.hidden,
  notice_dc: token.noticeDc,
  hp_current: token.hpCurrent,
  hp_max: token.hpMax,
  bars: token.bars,
  border_color: token.borderColor,
  conditions: [...token.conditions],
  exhaustion: token.exhaustion,
  death_successes: token.deathSaves.successes,
  death_failures: token.deathSaves.failures,
  stable: token.deathSaves.stable,
  copy_of: token.copyOf,
});
