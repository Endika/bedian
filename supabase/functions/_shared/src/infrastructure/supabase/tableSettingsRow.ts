// Generated from src/infrastructure/supabase/tableSettingsRow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isBarColors } from '../../domain/campaign/barColors.ts';
import { DISTANCE_UNITS } from '../../domain/campaign/distanceUnit.ts';
import { REPLY_LENGTHS } from '../../domain/campaign/replyLength.ts';
import { GM_MODES, PLAY_MODES, type TableSettings } from '../../domain/campaign/tableSettings.ts';

/** The table settings columns of a `public.campaigns` row, as the database sends them. */
export type TableSettingsColumns = {
  play_mode: unknown;
  gm_mode: unknown;
  lines: unknown;
  veils: unknown;
  romance: unknown;
  distance_unit: unknown;
  reply_length: unknown;
  bar_colors: unknown;
};

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** The settings a row holds, or null when it is not the shape the table enforces. */
export function tableSettingsFromRow(row: TableSettingsColumns): TableSettings | null {
  const {
    play_mode: playMode,
    gm_mode: gmMode,
    lines,
    veils,
    romance,
    distance_unit: unit,
    reply_length: length,
    bar_colors: barColors,
  } = row;
  const play = PLAY_MODES.find((mode) => mode === playMode);
  const gm = GM_MODES.find((mode) => mode === gmMode);
  const distanceUnit = DISTANCE_UNITS.find((known) => known === unit);
  const replyLength = REPLY_LENGTHS.find((known) => known === length);
  if (
    !play ||
    !gm ||
    !distanceUnit ||
    !replyLength ||
    !isBarColors(barColors) ||
    !isTextList(lines) ||
    !isTextList(veils) ||
    typeof romance !== 'boolean'
  ) {
    return null;
  }
  return {
    playMode: play,
    gmMode: gm,
    lines,
    veils,
    romance,
    distanceUnit,
    replyLength,
    barColors,
  };
}
