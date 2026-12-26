// Generated from src/domain/campaign/dossier/parseDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../../board/cleanText.ts';
import { MAX_LABEL_LENGTH } from '../../board/GridMap.ts';
import { givenPortraitOf } from '../../board/peoplePortraits.ts';
import { isObject } from '../../shared/schema.ts';
import { trimSpaces } from '../../shared/trimSpaces.ts';
import type { Dossier, DossierFoe } from './Dossier.ts';

/**
 * About 6 000 tokens: the dossier is sent whole in every turn, and the context budget leaves room
 * for the turn after it.
 */
export const MAX_DOSSIER_BYTES = 24 * 1024;

/** `line` fields are one line; `required` ones need something besides spaces and new lines. */
export type Bounds = { max: number; required: boolean; line: boolean };

const NAME: Bounds = { max: 80, required: true, line: true };
const SHORT: Bounds = { max: 160, required: false, line: true };
const LONG: Bounds = { max: 1000, required: false, line: false };
/** As long as a board label. */
const FOE_NAME: Bounds = { max: MAX_LABEL_LENGTH, required: false, line: true };
/** `LONG` with room for the text `placeInNotes` appends. */
const ENCOUNTER_NOTES: Bounds = { max: 1200, required: false, line: false };
const REQUIRED_LONG: Bounds = { max: 1000, required: true, line: false };

/** The database only bounds the size of the dossier. */
const TITLE_BOUNDS: Bounds = NAME;
const PREMISE_BOUNDS: Bounds = { max: 2000, required: true, line: false };
const HOOK_BOUNDS: Bounds = { max: 600, required: false, line: false };

type Section = { max: number; fields: Readonly<Record<string, Bounds>> };

export const DOSSIER_TEXT_BOUNDS = {
  title: TITLE_BOUNDS,
  premise: PREMISE_BOUNDS,
  hook: HOOK_BOUNDS,
} as const;

export const DOSSIER_SECTIONS = {
  scenes: { max: 30, fields: { title: NAME, summary: LONG } },
  places: { max: 40, fields: { name: NAME, description: LONG, secret: LONG } },
  npcs: {
    max: 40,
    fields: { name: NAME, role: SHORT, personality: LONG, goal: LONG, secret: LONG },
  },
  encounters: { max: 40, fields: { title: NAME, foes: LONG, notes: ENCOUNTER_NOTES } },
  treasures: { max: 40, fields: { name: NAME, where: SHORT, notes: LONG } },
  secrets: { max: 40, fields: { text: REQUIRED_LONG, revealWhen: LONG } },
} as const satisfies Record<string, Section>;

export type DossierIssueReason =
  | 'not_an_object'
  | 'not_text'
  | 'too_short'
  | 'new_line'
  | 'too_long'
  | 'not_a_list'
  | 'too_many'
  | 'bad_id'
  | 'repeated_id'
  | 'bad_count'
  | 'too_big';

/** `path` is like `title` or `npcs[2].name`. */
export type DossierIssue = { path: string; reason: DossierIssueReason };

/** `cleaned` are the paths of the dropped links to things not in the dossier. */
export type DossierParse =
  { ok: true; dossier: Dossier; cleaned: readonly string[] } | { ok: false; issue: DossierIssue };

/** Per scene: places, people and treasures, each. Per encounter: kinds of creature. */
export const MAX_LINKED = 12;
export const MAX_FOE_COUNT = 20;
const MAX_MONSTER_ID = 64;
const MONSTER_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NOT_BLANK = /\S/;

export const isDossierId = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);
const encoder = new TextEncoder();

const clean = (text: string): string =>
  trimSpaces(text.replaceAll('\t', ' ').split('\n').map(removeUncleanText).join('\n'));

const bad = (path: string, reason: DossierIssueReason) =>
  ({ ok: false, issue: { path, reason } }) as const;

function checkText(text: string, bounds: Bounds): DossierIssueReason | null {
  if (bounds.required && !NOT_BLANK.test(text)) return 'too_short';
  if (bounds.line && text.includes('\n')) return 'new_line';
  if ([...text].length > bounds.max) return 'too_long';
  return null;
}

export const textProblem = (value: string, bounds: Bounds): DossierIssueReason | null =>
  checkText(clean(value), bounds);

function readText(value: unknown, bounds: Bounds, path: string) {
  if (typeof value !== 'string') return bad(path, 'not_text');
  const text = clean(value);
  const reason = checkText(text, bounds);
  return reason === null ? ({ ok: true, value: text } as const) : bad(path, reason);
}

type Read = { ok: true; value: unknown } | ReturnType<typeof bad>;

function readLink(value: unknown, path: string): Read {
  if (value === undefined || value === null) return { ok: true, value: null };
  return isDossierId(value) ? { ok: true, value } : bad(path, 'bad_id');
}

const readPortrait = (value: unknown): Read => ({
  ok: true,
  value: givenPortraitOf(value) ?? undefined,
});

function readIds(value: unknown, path: string): Read {
  if (value === undefined) return { ok: true, value: [] };
  if (!Array.isArray(value)) return bad(path, 'not_a_list');
  if (value.length > MAX_LINKED) return bad(path, 'too_many');
  const seen = new Set<unknown>();
  for (const [index, id] of value.entries()) {
    if (!isDossierId(id)) return bad(`${path}[${index}]`, 'bad_id');
    if (seen.has(id)) return bad(`${path}[${index}]`, 'repeated_id');
    seen.add(id);
  }
  return { ok: true, value: [...value] };
}

function readFoes(value: unknown, path: string): Read {
  if (value === undefined) return { ok: true, value: [] };
  if (!Array.isArray(value)) return bad(path, 'not_a_list');
  if (value.length > MAX_LINKED) return bad(path, 'too_many');
  const seen = new Set<unknown>();
  const foes: DossierFoe[] = [];
  for (const [index, foe] of value.entries()) {
    const at = `${path}[${index}]`;
    if (!isObject(foe)) return bad(at, 'not_an_object');
    const { monsterId, count, name = '' } = foe;
    if (
      typeof monsterId !== 'string' ||
      monsterId.length > MAX_MONSTER_ID ||
      !MONSTER_ID.test(monsterId)
    ) {
      return bad(`${at}.monsterId`, 'bad_id');
    }
    if (seen.has(monsterId)) return bad(`${at}.monsterId`, 'repeated_id');
    seen.add(monsterId);
    if (!Number.isInteger(count) || (count as number) < 1 || (count as number) > MAX_FOE_COUNT) {
      return bad(`${at}.count`, 'bad_count');
    }
    const called = readText(name, FOE_NAME, `${at}.name`);
    if (!called.ok) return called;
    foes.push({
      monsterId,
      count: count as number,
      ...(called.value === '' ? {} : { name: called.value }),
    });
  }
  return { ok: true, value: foes };
}

/**
 * Stored encounters may carry a `where` text: it goes to the end of the notes, so nothing written
 * is lost.
 */
export function placeInNotes(encounter: Record<string, unknown>): Record<string, unknown> {
  const { where, notes, ...rest } = encounter;
  if (typeof where !== 'string' || typeof notes !== 'string' || !NOT_BLANK.test(where)) {
    return encounter;
  }
  const place = `Lugar: ${where}`;
  return { ...rest, notes: NOT_BLANK.test(notes) ? `${notes}\n${place}` : place };
}

const LINKS: Readonly<
  Record<string, Readonly<Record<string, (value: unknown, path: string) => Read>>>
> = {
  scenes: { placeIds: readIds, npcIds: readIds, treasureIds: readIds },
  places: { mapId: readLink },
  npcs: { portrait: readPortrait },
  encounters: { placeId: readLink, foeList: readFoes },
};

type Bound = (bounds: Bounds) => Bounds;

function readItems(value: unknown, section: Section, name: string, bound: Bound) {
  if (!Array.isArray(value)) return bad(name, 'not_a_list');
  if (value.length > section.max) return bad(name, 'too_many');
  const items: Record<string, unknown>[] = [];
  const ids = new Set<string>();
  for (const [index, written] of value.entries()) {
    const at = `${name}[${index}]`;
    if (!isObject(written)) return bad(at, 'not_an_object');
    const entry = name === 'encounters' ? placeInNotes(written) : written;
    if (!isDossierId(entry.id)) return bad(`${at}.id`, 'bad_id');
    if (ids.has(entry.id)) return bad(`${at}.id`, 'repeated_id');
    ids.add(entry.id);
    const item: Record<string, unknown> = { id: entry.id };
    for (const [field, bounds] of Object.entries(section.fields)) {
      const read = readText(entry[field], bound(bounds), `${at}.${field}`);
      if (!read.ok) return read;
      item[field] = read.value;
    }
    for (const [field, readLinkField] of Object.entries(LINKS[name] ?? {})) {
      const read = readLinkField(entry[field], `${at}.${field}`);
      if (!read.ok) return read;
      if (read.value !== undefined) item[field] = read.value;
    }
    items.push(item);
  }
  return { ok: true, value: items } as const;
}

const isNoLink = (value: unknown): boolean => ((value ?? []) as readonly unknown[]).length === 0;

/**
 * Links that hold nothing are left out, so a dossier without links serialises to the same bytes as
 * one that never had the fields.
 */
export function compactDossier(dossier: Dossier): Record<string, unknown> {
  const compact: Record<string, unknown> = { ...dossier };
  for (const [name, links] of Object.entries(LINKS)) {
    compact[name] = (compact[name] as readonly Record<string, unknown>[]).map((item) => {
      const stored = { ...item };
      for (const field of Object.keys(links)) {
        if (isNoLink(stored[field])) delete stored[field];
      }
      return stored;
    });
  }
  return compact;
}

/** Such as one that was deleted leaves. `cleaned` holds paths in the original. */
export function dropDanglingLinks(dossier: Dossier): { dossier: Dossier; cleaned: string[] } {
  const idsOf = (items: readonly { id: string }[]) => new Set(items.map((item) => item.id));
  const known = idsOf(dossier.places);
  const inScenes = {
    placeIds: known,
    npcIds: idsOf(dossier.npcs),
    treasureIds: idsOf(dossier.treasures),
  };
  const cleaned: string[] = [];
  const encounters = dossier.encounters.map((encounter, index) => {
    if (encounter.placeId === null || known.has(encounter.placeId)) return encounter;
    cleaned.push(`encounters[${index}].placeId`);
    return { ...encounter, placeId: null };
  });
  const scenes = dossier.scenes.map((scene, index) => {
    const kept = (field: keyof typeof inScenes) =>
      scene[field].filter((id, at) => {
        if (inScenes[field].has(id)) return true;
        cleaned.push(`scenes[${index}].${field}[${at}]`);
        return false;
      });
    return {
      ...scene,
      placeIds: kept('placeIds'),
      npcIds: kept('npcIds'),
      treasureIds: kept('treasureIds'),
    };
  });
  return { dossier: { ...dossier, scenes, encounters }, cleaned };
}

/** For a dossier still being written: required texts may be blank. */
export const parseUnfinishedDossier = (input: unknown): DossierParse =>
  readDossier(input, (bounds) => ({ ...bounds, required: false }));

/**
 * For input from a person or the database: tabs become spaces, unclean characters go and texts are
 * trimmed. Unknown fields are left out.
 */
export const parseDossier = (input: unknown): DossierParse =>
  readDossier(input, (bounds) => bounds);

function readDossier(input: unknown, bound: Bound): DossierParse {
  if (!isObject(input)) return bad('', 'not_an_object');
  const title = readText(input.title, bound(TITLE_BOUNDS), 'title');
  if (!title.ok) return title;
  const premise = readText(input.premise, bound(PREMISE_BOUNDS), 'premise');
  if (!premise.ok) return premise;
  const hook = readText(input.hook, bound(HOOK_BOUNDS), 'hook');
  if (!hook.ok) return hook;
  const dossier: Record<string, unknown> = {
    title: title.value,
    premise: premise.value,
    hook: hook.value,
  };
  for (const [name, section] of Object.entries(DOSSIER_SECTIONS)) {
    const items = readItems(input[name], section, name, bound);
    if (!items.ok) return items;
    dossier[name] = items.value;
  }
  const { dossier: linked, cleaned } = dropDanglingLinks(dossier as Dossier);
  if (encoder.encode(JSON.stringify(compactDossier(linked))).length > MAX_DOSSIER_BYTES) {
    return bad('', 'too_big');
  }
  return { ok: true, dossier: linked, cleaned };
}
