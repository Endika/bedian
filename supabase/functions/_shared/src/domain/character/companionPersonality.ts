// Generated from src/domain/character/companionPersonality.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../board/cleanText.ts';
import { isObject } from '../shared/schema.ts';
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

/** A flaw and a fear together still fit the 600 characters of the sheet. */
export const MAX_COMPANION_TEXT = 280;

export type PersonalityIssue = {
  path: string;
  reason: 'not_text' | 'too_short' | 'too_long';
};

export type PersonalityParse =
  { ok: true; personality: CompanionPersonality } | { ok: false; issues: PersonalityIssue[] };

const cleaned = (text: string): string =>
  trimSpaces(removeUncleanText(text.replace(/[\t\n]/g, ' ')));

type TextRead = { ok: true; text: string } | { ok: false; issue: PersonalityIssue };

function readText(raw: unknown, path: string): TextRead {
  if (typeof raw !== 'string') return { ok: false, issue: { path, reason: 'not_text' } };
  const text = cleaned(raw);
  if (text === '') return { ok: false, issue: { path, reason: 'too_short' } };
  // UTF-16 units, as the sheet counts them.
  if (text.length > MAX_COMPANION_TEXT) {
    return { ok: false, issue: { path, reason: 'too_long' } };
  }
  return { ok: true, text };
}

/** Tabs and new lines become spaces and unstorable characters go. Reports every wrong text. */
export function parseCompanionPersonality(value: unknown): PersonalityParse {
  const source = isObject(value) ? value : {};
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

export const sheetPersonality = (personality: CompanionPersonality): Personality => ({
  traits: personality.traits,
  ideals: personality.ideals,
  bonds: personality.bonds,
  flaws: `${personality.flaws} Miedos: ${personality.fears}`,
  relationships: personality.groupLine,
});
