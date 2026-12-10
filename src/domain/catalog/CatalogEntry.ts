export type CatalogEntry = {
  slug: string;
  title: string;
  pitch: string;
  levels: [number, number];
  durationHours: number;
  players: [number, number];
  tags: string[];
  profile: 'srd-5.2';
};

const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_LEVEL = 20;
const MAX_PLAYERS = 8;
const MAX_HOURS = 24;

function isText(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

function isRange(value: unknown, min: number, max: number): boolean {
  if (!Array.isArray(value) || value.length !== 2) return false;
  const [from, to] = value;
  return Number.isInteger(from) && Number.isInteger(to) && from >= min && to <= max && from <= to;
}

export function isValidCatalogEntry(entry: unknown): entry is CatalogEntry {
  if (!(entry instanceof Object)) return false;
  const e = entry as Record<string, unknown>;
  return (
    typeof e.slug === 'string' &&
    SLUG.test(e.slug) &&
    isText(e.title) &&
    isText(e.pitch) &&
    isRange(e.levels, 1, MAX_LEVEL) &&
    isRange(e.players, 1, MAX_PLAYERS) &&
    typeof e.durationHours === 'number' &&
    e.durationHours > 0 &&
    e.durationHours <= MAX_HOURS &&
    Array.isArray(e.tags) &&
    e.tags.length > 0 &&
    e.tags.every(isText) &&
    e.profile === 'srd-5.2'
  );
}
