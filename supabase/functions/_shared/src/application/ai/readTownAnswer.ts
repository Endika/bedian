// Generated from src/application/ai/readTownAnswer.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import {
  MAX_PROFILE_LENGTH,
  MAX_ROLE_LENGTH,
  MAX_SAID_LENGTH,
  MAX_TOWN_LINES,
  MAX_TOWNSFOLK,
  oneLine,
  type TalkLine,
  type Town,
  type Townsperson,
  talksAmong,
  townspersonId,
} from '../../domain/ambient/Town.ts';
import { MAX_LABEL_LENGTH } from '../../domain/board/GridMap.ts';
import { isObject } from '../../domain/shared/schema.ts';
import type { DraftIssue } from './dossierPrompt.ts';

export type TownAnswer = { ok: true; town: Town } | { ok: false; issues: readonly DraftIssue[] };

type Known = {
  /** The people the game master wrote, who come back as they were with what the model says for them. */
  people: readonly Townsperson[];
  /** The ids of the portraits a new person may wear. */
  portraits: ReadonlySet<string>;
  /** How many people the place is to have in all. */
  count: number;
  newId(): string;
};

const listOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);
const textOf = (value: unknown, max: number): string =>
  typeof value === 'string' ? oneLine(value, max) : '';
// Stryker disable next-line MethodExpression: equivalent, the names compare alike in either case
const nameKey = (name: unknown): string => textOf(name, MAX_LABEL_LENGTH).toLowerCase();

const linesOf = (value: unknown): string[] =>
  listOf(value)
    .map((line) => textOf(line, MAX_SAID_LENGTH))
    .filter((line) => line !== '')
    .slice(0, MAX_TOWN_LINES);

/**
 * The town a model wrote, as far as it can be used: a text too long is cut and a person with no name of their own is left
 * out, and so is a talk with somebody who is not there. What the game master wrote stays as it was; only what it left
 * blank is filled in. With nobody who says anything there is no town, and the issue says so.
 */
export function readTownAnswer(
  raw: unknown,
  { people, portraits, count, newId }: Known,
): TownAnswer {
  const answer = isObject(raw) ? raw : {};
  const written = new Map<string, Record<string, unknown>>();
  for (const entry of listOf(answer.people)) {
    if (!isObject(entry)) continue;
    const key = nameKey(entry.name);
    if (key !== '' && !written.has(key)) written.set(key, entry);
  }
  const personOf = (entry: Record<string, unknown>, id: string): Townsperson => ({
    id,
    name: textOf(entry.name, MAX_LABEL_LENGTH),
    role: textOf(entry.role, MAX_ROLE_LENGTH),
    portrait: [...portraits].find((portrait) => portrait === entry.portrait) ?? null,
    profile: textOf(entry.profile, MAX_PROFILE_LENGTH),
    moves: entry.moves === 'stay' ? 'stay' : 'stroll',
    lines: linesOf(entry.lines),
  });
  const kept = people.map((person) => {
    const entry = written.get(nameKey(person.name));
    if (entry === undefined) return person;
    const draft = personOf(entry, person.id);
    return {
      ...person,
      role: person.role || draft.role,
      portrait: person.portrait ?? draft.portrait,
      profile: person.profile || draft.profile,
      lines: draft.lines.length > 0 ? draft.lines : person.lines,
    };
  });
  const taken = new Set(people.map(({ name }) => nameKey(name)));
  const room = Math.max(0, Math.min(count, MAX_TOWNSFOLK) - kept.length);
  const added = [...written]
    .filter(([key]) => !taken.has(key))
    .slice(0, room)
    .map(([, entry]) => personOf(entry, townspersonId(newId())));
  const everyone = [...kept, ...added];
  if (!everyone.some(({ lines }) => lines.length > 0)) {
    return {
      ok: false,
      issues: [{ path: 'people', reason: 'must have people with a "name" and their "lines"' }],
    };
  }
  const idOf = new Map(everyone.map(({ id, name }) => [nameKey(name), id]));
  const talks = listOf(answer.talks).map((talk) =>
    listOf(talk).flatMap((said): TalkLine[] => {
      const who = isObject(said) ? idOf.get(nameKey(said.who)) : undefined;
      return who === undefined
        ? // Stryker disable next-line ArrayDeclaration: equivalent, what nobody of the place says is left out below
          []
        : [{ who, text: textOf((said as { text: unknown }).text, MAX_SAID_LENGTH) }];
    }),
  );
  return { ok: true, town: { people: everyone, talks: talksAmong(everyone, talks) } };
}
