import { isCleanText } from '../../../domain/board/cleanText';
import {
  MAX_CHARACTER_LEVEL,
  MAX_PLAYERS,
  MAX_REQUEST_LENGTH,
} from '../../../domain/campaign/dossier/draftRequest';
import type { CharacterSummary } from '../../character/CharacterRepository';
import type { Seat } from '../CampaignSeats';
import { principalOf } from '../seats';
import type { DraftRequest } from './CampaignWriter';

export const SUGGESTIONS: readonly string[] = [
  'Aventura corta de 2 horas en un pantano',
  'Misterio en un monasterio en la nieve',
  'Rescate en una mina abandonada',
  'Piratas en un archipiélago que flota sobre las nubes',
  'Una ciudad bajo el mar donde nadie recuerda la superficie',
  'Robo en un tren que cruza un desierto de cristal',
];

export type DraftForm = { count: string; levels: readonly string[] };

export type DraftIssue =
  | { field: 'request'; message: string }
  | { field: 'count'; message: string }
  | { field: 'level'; index: number; message: string };

export type DraftInput = Omit<DraftRequest, 'campaignId'>;

const levelOf = (summary: CharacterSummary): number =>
  Math.min(
    MAX_CHARACTER_LEVEL,
    summary.classes.reduce((total, { level }) => total + level, 0),
  );

/**
 * A level the person cannot read is 1 (a game master reads only their own); no seats: one player of
 * level 1.
 */
export function defaultParty(seats: readonly Seat[], mine: readonly CharacterSummary[]): DraftForm {
  const levels = seats
    .slice(0, MAX_PLAYERS)
    .map((seat) => {
      const character = mine.find(({ id }) => id === principalOf(seat)?.id);
      return character ? Math.max(1, levelOf(character)) : 1;
    })
    .map(String);
  return levels.length === 0
    ? { count: '1', levels: ['1'] }
    : { count: String(levels.length), levels };
}

const asNumber = (text: string): number => (/^\d{1,3}$/.test(text.trim()) ? Number(text) : NaN);

const readCount = (text: string): number | null => {
  const count = asNumber(text);
  return count >= 1 && count <= MAX_PLAYERS ? count : null;
};

export function withCount(form: DraftForm, count: string): DraftForm {
  const size = readCount(count);
  if (size === null) return { ...form, count };
  const last = form.levels.at(-1) ?? '1';
  const levels = Array.from({ length: size }, (_, index) => form.levels[index] ?? last);
  return { ...form, count, levels };
}

export const withLevel = (form: DraftForm, index: number, level: string): DraftForm => ({
  ...form,
  levels: form.levels.map((current, at) => (at === index ? level : current)),
});

const requestIssue = (request: string, optional: boolean): DraftIssue | null => {
  const text = request.trim();
  if (text === '' && !optional) {
    return { field: 'request', message: 'Cuéntale al máster qué aventura quieres.' };
  }
  if ([...text].length > MAX_REQUEST_LENGTH) {
    return {
      field: 'request',
      message: `La petición se pasa de ${MAX_REQUEST_LENGTH} caracteres: acórtala.`,
    };
  }
  return isCleanText(text)
    ? null
    : { field: 'request', message: 'La petición lleva caracteres que no se admiten.' };
};

/** May be `optional` when completing a dossier. */
export function checkDraft(
  request: string,
  form: DraftForm,
  optional = false,
): { ok: true; value: DraftInput } | { ok: false; issue: DraftIssue } {
  const issue = requestIssue(request, optional);
  if (issue) return { ok: false, issue };
  const count = readCount(form.count);
  if (count === null) {
    return {
      ok: false,
      issue: { field: 'count', message: `Indica entre 1 y ${MAX_PLAYERS} jugadores.` },
    };
  }
  const levels = form.levels.map(asNumber);
  const bad = levels.findIndex((level) => !(level >= 1 && level <= MAX_CHARACTER_LEVEL));
  if (bad !== -1) {
    return {
      ok: false,
      issue: {
        field: 'level',
        index: bad,
        message: `El nivel del jugador ${bad + 1} va de 1 a ${MAX_CHARACTER_LEVEL}.`,
      },
    };
  }
  return { ok: true, value: { request: request.trim(), players: { count, levels } } };
}
