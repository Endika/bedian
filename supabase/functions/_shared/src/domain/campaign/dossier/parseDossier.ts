// Generated from src/domain/campaign/dossier/parseDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../../board/cleanText.ts';
import { MAX_LABEL_LENGTH } from '../../board/GridMap.ts';
import { isPeoplePortrait } from '../../board/peoplePortraits.ts';
import { isObject } from '../../shared/schema.ts';
import { trimSpaces } from '../../shared/trimSpaces.ts';
import type { Dossier, DossierFoe } from './Dossier.ts';

/** About 6 000 tokens once written: the dossier is sent whole in every turn, and the context budget leaves room for the turn after it. */
export const MAX_DOSSIER_BYTES = 24 * 1024;

/** `line` fields are one line; the others may hold new lines. `required` ones need something besides spaces and new lines. */
export type Bounds = { max: number; required: boolean; line: boolean };

const NAME: Bounds = { max: 80, required: true, line: true };
const SHORT: Bounds = { max: 160, required: false, line: true };
const LONG: Bounds = { max: 1000, required: false, line: false };
/** What the board calls a creature: as long as a label. */
const FOE_NAME: Bounds = { max: MAX_LABEL_LENGTH, required: false, line: true };
/** `LONG` with room for the place an old encounter named in a text of its own (`placeInNotes`). */
const ENCOUNTER_NOTES: Bounds = { max: 1200, required: false, line: false };
const REQUIRED_LONG: Bounds = { max: 1000, required: true, line: false };

/** The limits of the text fields of the dossier; the database only bounds its size. */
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

/** The first thing wrong, with where it is: `title`, or `npcs[2].name`. */
export type DossierIssue = { path: string; reason: DossierIssueReason };

/** `cleaned` are the paths of the links to things that are not in the dossier, which were dropped. */
export type DossierParse =
  { ok: true; dossier: Dossier; cleaned: readonly string[] } | { ok: false; issue: DossierIssue };

/** How many places, people and treasures a scene has, each, and how many kinds of creature an encounter. */
export const MAX_LINKED = 12;
export const MAX_FOE_COUNT = 20;
const MAX_MONSTER_ID = 64;
const MONSTER_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NOT_BLANK = /\S/;

/** Whether `value` is an id the dossier accepts: a lowercase UUID. */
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

/** What is wrong with a text the way `parseDossier` would read it, if anything. */
export const textProblem = (value: string, bounds: Bounds): DossierIssueReason | null =>
  checkText(clean(value), bounds);

function readText(value: unknown, bounds: Bounds, path: string) {
  if (typeof value !== 'string') return bad(path, 'not_text');
  const text = clean(value);
  const reason = checkText(text, bounds);
  return reason === null ? ({ ok: true, value: text } as const) : bad(path, reason);
}

type Read = { ok: true; value: unknown } | ReturnType<typeof bad>;

/** A link that may be missing, which reads as none. */
function readLink(value: unknown, path: string): Read {
  if (value === undefined || value === null) return { ok: true, value: null };
  return isDossierId(value) ? { ok: true, value } : bad(path, 'bad_id');
}

/** The face of a person. One there is not reads as none, as it is only how they look. */
const readPortrait = (value: unknown): Read => ({
  ok: true,
  value: typeof value === 'string' && isPeoplePortrait(value) ? value : undefined,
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
 * An encounter used to have a text of its own for the place, `where`: what one holds goes to the
 * end of its notes, so nothing that was written is lost.
 */
export function placeInNotes(encounter: Record<string, unknown>): Record<string, unknown> {
  const { where, notes, ...rest } = encounter;
  if (typeof where !== 'string' || typeof notes !== 'string' || !NOT_BLANK.test(where)) {
    return encounter;
  }
  const place = `Lugar: ${where}`;
  return { ...rest, notes: NOT_BLANK.test(notes) ? `${notes}\n${place}` : place };
}

/** The links of each section, by field. Every one may be missing. */
const LINKS: Readonly<
  Record<string, Readonly<Record<string, (value: unknown, path: string) => Read>>>
> = {
  scenes: { placeIds: readIds, npcIds: readIds, treasureIds: readIds },
  places: { mapId: readLink },
  npcs: { portrait: readPortrait },
  encounters: { placeId: readLink, foeList: readFoes },
};

/** The bounds a text is held to. */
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

/** A link is missing, null, a text or a list: only the first two and an empty list hold nothing. */
const isNoLink = (value: unknown): boolean => ((value ?? []) as readonly unknown[]).length === 0;

/**
 * The dossier as it is stored: a link that holds nothing is left out, since a missing one reads as
 * none. A dossier without links is the same bytes it was before they existed.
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

/**
 * Takes out the links to things that are not in the dossier, as one that was deleted leaves them,
 * and tells where they were, by the paths of the original.
 */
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

/** `parseDossier` for one that is still being written: the texts it needs may be blank. */
export const parseUnfinishedDossier = (input: unknown): DossierParse =>
  readDossier(input, (bounds) => ({ ...bounds, required: false }));

/**
 * Checks what came from a person or from the database and gives the dossier cleaned: a tab becomes
 * a space, the characters `isCleanText` refuses go (new lines stay in the texts that may have them)
 * and the spaces around every text are trimmed. Fields it does not know are left out; the links
 * that are missing read as none, and the ones to something that is not there are dropped (`cleaned`).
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
