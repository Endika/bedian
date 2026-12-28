// Generated from src/infrastructure/supabase/tokenRow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { AMBIENT_PORTRAITS } from '../../content/ambient/portraits.ts';
import { ILLUSTRATED_CREATURES } from '../../content/creatures/images.ts';
import { type BoardToken, shownFace } from '../../domain/board/BoardToken.ts';
import { creatureStockName } from '../../domain/board/creaturePortrait.ts';
import type { SizeCategory, TokenSide } from '../../domain/board/GridMap.ts';
import { givenPortraitOf } from '../../domain/board/peoplePortraits.ts';
import type { TokenBars } from '../../domain/board/tokenBars.ts';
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
  monster_id: string | null;
  portrait: string | null;
  speed_feet: number;
  darkvision_feet: number;
  light: Record<string, unknown> | null;
  visible_to_party: boolean;
  hidden: boolean;
  hp_current: number | null;
  hp_max: number | null;
  bars: TokenBars;
  border_color: string | null;
  notice_dc: number | null;
  conditions: string[];
  exhaustion: number;
  death_successes: number;
  death_failures: number;
  stable: boolean;
};

/** Only the server reads it, never the web. */
export type SecretRow = {
  copy_of: string | null;
  real_label: string | null;
  real_side: TokenCoverSide | null;
  cover_portrait: string | null;
};

type TokenCoverSide = NonNullable<BoardToken['cover']>['side'];

/** Read from the sheet by path, so the sheet itself is not sent. */
export type CharacterLook = {
  portrait_asset_id: string | null;
  species_id?: string | null;
  gender?: string | null;
  class_id?: string | null;
};

/** The portrait is kept only on the character. */
export type StoredTokenRow = TokenRow & {
  token_secrets?: SecretRow | null;
  characters?: CharacterLook | null;
};

/** Players never read the secret. */
export const TOKEN_COLUMNS =
  '*, token_secrets!token_secrets_token_id_fkey(*), characters!tokens_character_id_fkey(portrait_asset_id, species_id:data->>speciesId, gender:data->>grammaticalGender, class_id:data->classes->0->>classId)';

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

/** The row holds what the group is shown (a disguise's cover); the truth is in the secret. */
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
    monsterId: row.monster_id,
    speedFeet: row.speed_feet,
    darkvisionFeet: row.darkvision_feet,
    light: row.light,
    visibleToParty: row.visible_to_party,
    hidden: row.hidden,
    noticeDc: row.notice_dc,
    hpCurrent: row.hp_current,
    hpMax: row.hp_max,
    hpState: null,
    bars: row.bars,
    borderColor: row.border_color,
    portraitAssetId: row.characters?.portrait_asset_id ?? null,
    defaultPortrait:
      stockPortraitOf(row.characters) ??
      row.portrait ??
      illustrationOf(row.monster_id) ??
      AMBIENT_PORTRAITS.get(row.ambient_script) ??
      null,
    conditions: row.conditions,
    exhaustion: row.exhaustion,
    deathSaves: {
      successes: row.death_successes,
      failures: row.death_failures,
      stable: row.stable,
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

/** Players read the row, so it holds the shown face, never the truth of a disguise. */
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

/** Always in the same order, as the database gives them back in another one after each write. */
export const toTokens = (rows: readonly StoredTokenRow[]): BoardToken[] =>
  rows.map(toToken).sort((one, other) => one.id.localeCompare(other.id));
