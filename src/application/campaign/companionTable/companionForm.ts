import { isCleanText } from '../../../domain/board/cleanText';
import {
  MAX_AI_COMPANIONS,
  MAX_CONCEPT_LENGTH,
} from '../../../domain/campaign/companion/companionRequest';
import { MAX_CHARACTER_LEVEL } from '../../../domain/campaign/dossier/draftRequest';
import type { CharacterSummary } from '../../character/CharacterRepository';
import type { Seat } from '../CampaignSeats';
import { principalOf } from '../seats';

/** Ideas that fill in a concept when picked, for a game master who does not know where to start. */
export const COMPANION_SUGGESTIONS: readonly string[] = [
  'Una clériga gruñona que odia los barcos',
  'Un pícaro halfling que cuenta chistes malos y solo roba lo imprescindible',
  'Un guerrero veterano, de pocas palabras, que teme a la oscuridad',
];

/** The seats of an AI companion that already has its character. */
export const companionSeats = (seats: readonly Seat[]): readonly Seat[] =>
  seats.filter((seat) => seat.controller === 'ai' && principalOf(seat) !== null);

/** How many companions more the table takes. */
export const roomForCompanions = (seats: readonly Seat[]): number =>
  Math.max(0, MAX_AI_COMPANIONS - companionSeats(seats).length);

const levelOf = (summary: CharacterSummary): number =>
  summary.classes.reduce((total, { level }) => total + level, 0);

/**
 * The level the companions start at: the average of the characters at the table that the person can
 * read (a game master only reads their own), rounded, and level 1 when there are none.
 */
export function partyLevel(seats: readonly Seat[], mine: readonly CharacterSummary[]): number {
  const levels = seats.flatMap((seat) => {
    const character = mine.find(({ id }) => id === principalOf(seat)?.id);
    return character ? [Math.max(1, levelOf(character))] : [];
  });
  if (levels.length === 0) return 1;
  const average = levels.reduce((total, level) => total + level, 0) / levels.length;
  return Math.min(MAX_CHARACTER_LEVEL, Math.round(average));
}

export type ConceptIssue = { index: number; message: string };

/** The first concept that cannot be sent, or the concepts trimmed and ready. */
export function checkConcepts(
  concepts: readonly string[],
): { ok: true; value: readonly string[] } | { ok: false; issue: ConceptIssue } {
  for (const [index, concept] of concepts.entries()) {
    const text = concept.trim();
    const number = index + 1;
    if (text === '') {
      return {
        ok: false,
        issue: { index, message: `Cuéntale al máster cómo es el compañero ${number}.` },
      };
    }
    if ([...text].length > MAX_CONCEPT_LENGTH) {
      return {
        ok: false,
        issue: {
          index,
          message: `La idea del compañero ${number} se pasa de ${MAX_CONCEPT_LENGTH} caracteres: acórtala.`,
        },
      };
    }
    if (!isCleanText(text)) {
      return {
        ok: false,
        issue: {
          index,
          message: `La idea del compañero ${number} lleva caracteres que no se admiten.`,
        },
      };
    }
  }
  return { ok: true, value: concepts.map((concept) => concept.trim()) };
}

/** A count typed by the person, kept within what the table takes. */
export function readCompanionCount(text: string, room: number): number {
  const count = /^\d{1,3}$/.test(text.trim()) ? Number(text) : 0;
  return Math.min(count, room);
}
