// Generated from src/domain/campaign/tableSettings.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { trimSpaces } from '../shared/trimSpaces.ts';
import { type BarColors, DEFAULT_BAR_COLORS } from './barColors.ts';
import { DEFAULT_DISTANCE_UNIT, type DistanceUnit } from './distanceUnit.ts';
import { DEFAULT_REPLY_LENGTH, type ReplyLength } from './replyLength.ts';

export const PLAY_MODES = ['facil', 'normal', 'heroe'] as const;
export const GM_MODES = ['ia', 'copiloto', 'humano'] as const;

export type PlayMode = (typeof PLAY_MODES)[number];
export type GmMode = (typeof GM_MODES)[number];

/** How a table wants to be played; the database enforces the same limits. */
export type TableSettings = {
  playMode: PlayMode;
  gmMode: GmMode;
  /** Topics that never appear at the table. */
  lines: readonly string[];
  /** Topics that may happen but are told without detail. */
  veils: readonly string[];
  romance: boolean;
  /** What distances are shown and typed in at this table; the rules stay in feet. */
  distanceUnit: DistanceUnit;
  /** How much the AI writes in each reply. */
  replyLength: ReplyLength;
  /** The colours of the three bars of a token at this table. */
  barColors: BarColors;
};

export const DEFAULT_TABLE_SETTINGS: TableSettings = {
  playMode: 'normal',
  gmMode: 'ia',
  lines: [],
  veils: [],
  romance: false,
  distanceUnit: DEFAULT_DISTANCE_UNIT,
  replyLength: DEFAULT_REPLY_LENGTH,
  barColors: DEFAULT_BAR_COLORS,
};

export const MAX_LIMITS = 10;
export const MAX_LIMIT_LENGTH = 120;

export type TableSettingsIssue =
  | { field: 'lines' | 'veils'; reason: 'too_many' }
  | { field: 'lines' | 'veils'; reason: 'too_long'; item: string };

/** Trims the spaces around every item (only spaces, as `btrim` does), drops the empty ones and the repeats (the first wins), as the database does. */
export function normalizeLimits(items: readonly string[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    const trimmed = trimSpaces(item);
    if (trimmed !== '') seen.add(trimmed);
  }
  return [...seen];
}

/** What the database would refuse, so a screen can say it before saving. */
export function validateTableSettings(settings: TableSettings): TableSettingsIssue[] {
  const issues: TableSettingsIssue[] = [];
  for (const field of ['lines', 'veils'] as const) {
    const items = normalizeLimits(settings[field]);
    if (items.length > MAX_LIMITS) issues.push({ field, reason: 'too_many' });
    for (const item of items) {
      if ([...item].length > MAX_LIMIT_LENGTH) issues.push({ field, reason: 'too_long', item });
    }
  }
  return issues;
}
