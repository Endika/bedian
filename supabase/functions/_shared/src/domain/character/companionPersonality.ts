// Generated from src/domain/character/companionPersonality.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../board/cleanText.ts';
import { trimSpaces } from '../shared/trimSpaces.ts';
import type { Personality } from './Character.ts';

export const COMPANION_PERSONALITY_FIELDS = [
  'traits',
  'ideals',
  'bonds',
  'flaws',
  'fears',
  'groupLine',
] as const;

export type CompanionPersonality = Readonly<
  Record<(typeof COMPANION_PERSONALITY_FIELDS)[number], string>
>;

/** The longest text of the personality; a flaw and a fear together still fit the 600 characters of the sheet. */
export const MAX_COMPANION_TEXT = 280;

export type PersonalityIssue = {
  path: string;
  reason: 'not_text' | 'too_short' | 'too_long';
};

export type PersonalityParse =
  | { ok: true; personality: CompanionPersonality }
  | { ok: false; issues: PersonalityIssue[] };

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const cleaned = (text: string): string =>
  trimSpaces(removeUncleanText(text.replace(/[\t\n]/g, ' ')));

type TextRead = { ok: true; text: string } | { ok: false; issue: PersonalityIssue };

function readText(raw: unknown, path: string): TextRead {
  if (typeof raw !== 'string') return { ok: false, issue: { path, reason: 'not_text' } };
  const text = cleaned(raw);
  if (text === '') return { ok: false, issue: { path, reason: 'too_short' } };
  // UTF-16 units, as the sheet counts them: the flaws and the fears together then fit the 600 of a sheet.
  if (text.length > MAX_COMPANION_TEXT) {
    return { ok: false, issue: { path, reason: 'too_long' } };
  }
  return { ok: true, text };
}

/**
 * Reads the personality of a companion: six texts of one line, cleaned the way the dossier's are
 * (the characters that cannot be stored go, a tab or a new line becomes a space), none blank and
 * none longer than `MAX_COMPANION_TEXT`. Every text that is wrong is reported.
 */
export function parseCompanionPersonality(value: unknown): PersonalityParse {
  const source = isRecord(value) ? value : {};
  const read = COMPANION_PERSONALITY_FIELDS.map((field) => ({
    field,
    ...readText(source[field], `personality.${field}`),
  }));
  const issues = read.flatMap((entry) => (entry.ok ? [] : [entry.issue]));
  if (issues.length > 0) return { ok: false, issues };
  return {
    ok: true,
    personality: Object.fromEntries(
      read.map((entry) => [entry.field, (entry as { text: string }).text]),
    ) as CompanionPersonality,
  };
}

/** The personality as the sheet keeps it: the fears join the flaws, and the line about the group is the relationships. */
export const sheetPersonality = (personality: CompanionPersonality): Personality => ({
  traits: personality.traits,
  ideals: personality.ideals,
  bonds: personality.bonds,
  flaws: `${personality.flaws} Miedos: ${personality.fears}`,
  relationships: personality.groupLine,
});
