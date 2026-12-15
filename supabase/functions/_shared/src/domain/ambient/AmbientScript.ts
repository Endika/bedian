// Generated from src/domain/ambient/AmbientScript.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCleanText } from '../board/cleanText.ts';
import { SIZE_CATEGORIES, type SizeCategory } from '../board/GridMap.ts';

export const AMBIENT_CATEGORIES = [
  'ciudad',
  'taberna',
  'camino',
  'mazmorra',
  'naturaleza',
  'templo',
] as const;
export type AmbientCategory = (typeof AMBIENT_CATEGORIES)[number];

export const AMBIENT_REACTIONS = ['ignore', 'greet', 'flee', 'watch', 'call_guards'] as const;
export type AmbientReaction = (typeof AMBIENT_REACTIONS)[number];

/** `patrol` follows a route the game master marks when placing it. */
export type AmbientBehaviour =
  | { kind: 'idle' }
  | { kind: 'wander'; radius: number }
  | { kind: 'patrol' };

/** A background character the game master can place on a map: what it is, how it moves and what it says. */
export type AmbientScript = {
  id: string;
  name: string;
  description: string;
  category: AmbientCategory;
  size: Extract<SizeCategory, 'tiny' | 'small' | 'medium' | 'large'>;
  behaviour: AmbientBehaviour;
  lines: string[];
  reaction: AmbientReaction;
};

export const MIN_LINES = 3;
export const MAX_LINES = 8;
export const MAX_WANDER_RADIUS = 10;
export const MAX_TEXT_LENGTH = 160;

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SIZES: readonly string[] = SIZE_CATEGORIES.slice(0, 4);

const isText = (value: unknown): value is string =>
  typeof value === 'string' &&
  value.trim() !== '' &&
  value.length <= MAX_TEXT_LENGTH &&
  isCleanText(value);

const isOneOf = (options: readonly unknown[], value: unknown): boolean => options.includes(value);

function isBehaviour(value: unknown): boolean {
  if (!(value instanceof Object)) return false;
  const b = value as Record<string, unknown>;
  if (b.kind === 'wander') {
    return (
      Number.isInteger(b.radius) &&
      (b.radius as number) >= 1 &&
      (b.radius as number) <= MAX_WANDER_RADIUS
    );
  }
  return b.kind === 'idle' || b.kind === 'patrol';
}

export function isValidAmbientScript(script: unknown): script is AmbientScript {
  if (!(script instanceof Object)) return false;
  const s = script as Record<string, unknown>;
  return (
    typeof s.id === 'string' &&
    SLUG.test(s.id) &&
    isText(s.name) &&
    isText(s.description) &&
    isOneOf(AMBIENT_CATEGORIES, s.category) &&
    isOneOf(SIZES, s.size) &&
    isBehaviour(s.behaviour) &&
    Array.isArray(s.lines) &&
    s.lines.length >= MIN_LINES &&
    s.lines.length <= MAX_LINES &&
    s.lines.every(isText) &&
    isOneOf(AMBIENT_REACTIONS, s.reaction)
  );
}
