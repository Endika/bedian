// Generated from src/domain/campaign/dossier/parseDossier.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { removeUncleanText } from '../../board/cleanText.ts';
import { trimSpaces } from '../../shared/trimSpaces.ts';
import type { Dossier } from './Dossier.ts';

/** About 6 000 tokens once written: the dossier is sent whole in every turn, and the context budget leaves room for the turn after it. */
export const MAX_DOSSIER_BYTES = 24 * 1024;

/** `line` fields are one line; the others may hold new lines. `required` ones need something besides spaces and new lines. */
type Bounds = { max: number; required: boolean; line: boolean };

const NAME: Bounds = { max: 80, required: true, line: true };
const SHORT: Bounds = { max: 160, required: false, line: true };
const LONG: Bounds = { max: 1000, required: false, line: false };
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
  encounters: { max: 40, fields: { title: NAME, where: SHORT, foes: LONG, notes: LONG } },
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
  | 'too_big';

/** The first thing wrong, with where it is: `title`, or `npcs[2].name`. */
export type DossierIssue = { path: string; reason: DossierIssueReason };

export type DossierParse = { ok: true; dossier: Dossier } | { ok: false; issue: DossierIssue };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const NOT_BLANK = /\S/;

/** Whether `value` is an id the dossier accepts: a lowercase UUID. */
export const isDossierId = (value: unknown): value is string =>
  typeof value === 'string' && UUID.test(value);
const encoder = new TextEncoder();

const clean = (text: string): string =>
  trimSpaces(text.replaceAll('\t', ' ').split('\n').map(removeUncleanText).join('\n'));

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const bad = (path: string, reason: DossierIssueReason) =>
  ({ ok: false, issue: { path, reason } }) as const;

function readText(value: unknown, bounds: Bounds, path: string) {
  if (typeof value !== 'string') return bad(path, 'not_text');
  const text = clean(value);
  if (bounds.required && !NOT_BLANK.test(text)) return bad(path, 'too_short');
  if (bounds.line && text.includes('\n')) return bad(path, 'new_line');
  if ([...text].length > bounds.max) return bad(path, 'too_long');
  return { ok: true, value: text } as const;
}

function readItems(value: unknown, section: Section, name: string) {
  if (!Array.isArray(value)) return bad(name, 'not_a_list');
  if (value.length > section.max) return bad(name, 'too_many');
  const items: Record<string, string>[] = [];
  const ids = new Set<string>();
  for (const [index, entry] of value.entries()) {
    const at = `${name}[${index}]`;
    if (!isRecord(entry)) return bad(at, 'not_an_object');
    if (!isDossierId(entry.id)) return bad(`${at}.id`, 'bad_id');
    if (ids.has(entry.id)) return bad(`${at}.id`, 'repeated_id');
    ids.add(entry.id);
    const item: Record<string, string> = { id: entry.id };
    for (const [field, bounds] of Object.entries(section.fields)) {
      const read = readText(entry[field], bounds, `${at}.${field}`);
      if (!read.ok) return read;
      item[field] = read.value;
    }
    items.push(item);
  }
  return { ok: true, value: items } as const;
}

/**
 * Checks what came from a person or from the database and gives the dossier cleaned: a tab becomes
 * a space, the characters `isCleanText` refuses go (new lines stay in the texts that may have them)
 * and the spaces around every text are trimmed. Fields it does not know are left out.
 */
export function parseDossier(input: unknown): DossierParse {
  if (!isRecord(input)) return bad('', 'not_an_object');
  const title = readText(input.title, TITLE_BOUNDS, 'title');
  if (!title.ok) return title;
  const premise = readText(input.premise, PREMISE_BOUNDS, 'premise');
  if (!premise.ok) return premise;
  const hook = readText(input.hook, HOOK_BOUNDS, 'hook');
  if (!hook.ok) return hook;
  const dossier: Record<string, unknown> = {
    title: title.value,
    premise: premise.value,
    hook: hook.value,
  };
  for (const [name, section] of Object.entries(DOSSIER_SECTIONS)) {
    const items = readItems(input[name], section, name);
    if (!items.ok) return items;
    dossier[name] = items.value;
  }
  if (encoder.encode(JSON.stringify(dossier)).length > MAX_DOSSIER_BYTES) {
    return bad('', 'too_big');
  }
  return { ok: true, dossier: dossier as Dossier };
}
