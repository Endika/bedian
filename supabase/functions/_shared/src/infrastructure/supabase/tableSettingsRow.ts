// Generated from src/infrastructure/supabase/tableSettingsRow.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { GM_MODES, PLAY_MODES, type TableSettings } from '../../domain/campaign/tableSettings.ts';

/** The table settings columns of a `public.campaigns` row, as the database sends them. */
export type TableSettingsColumns = {
  play_mode: unknown;
  gm_mode: unknown;
  lines: unknown;
  veils: unknown;
  romance: unknown;
};

const isTextList = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');

/** The settings a row holds, or null when it is not the shape the table enforces. */
export function tableSettingsFromRow(row: TableSettingsColumns): TableSettings | null {
  const { play_mode: playMode, gm_mode: gmMode, lines, veils, romance } = row;
  const play = PLAY_MODES.find((mode) => mode === playMode);
  const gm = GM_MODES.find((mode) => mode === gmMode);
  if (!play || !gm || !isTextList(lines) || !isTextList(veils) || typeof romance !== 'boolean') {
    return null;
  }
  return { playMode: play, gmMode: gm, lines, veils, romance };
}
