import type { CharacterSummary } from '../character/CharacterRepository';
import { SEAT_LIMIT, type Seat } from './CampaignSeats';

export const FREE_SEAT_LABEL = 'Plaza libre';
export const AI_SEAT_LABEL = 'Compañero IA';
export const NO_CHARACTER_LABEL = 'Sin ficha';
const UNNAMED_PERSON = 'Alguien';

/** Who sits at a seat, as the list says it. */
export function occupantLabel(seat: Seat): string {
  if (seat.controller === 'ai') return AI_SEAT_LABEL;
  if (seat.userId === null) return FREE_SEAT_LABEL;
  const name = seat.displayName ?? UNNAMED_PERSON;
  return seat.isMe ? `${name} (tú)` : name;
}

/** What a seat plays; a free seat plays nothing, so it says nothing. */
export function characterLabel(seat: Seat): string | null {
  if (seat.controller === 'player' && seat.userId === null) return null;
  return seat.characterName ?? NO_CHARACTER_LABEL;
}

export function isFreePersonSeat(seat: Seat): boolean {
  return seat.controller === 'player' && seat.userId === null;
}

export function isTakenPersonSeat(seat: Seat): boolean {
  return seat.controller === 'player' && seat.userId !== null;
}

export function isFull(seats: readonly Seat[]): boolean {
  return seats.length >= SEAT_LIMIT;
}

export function seatName(seat: Pick<Seat, 'position'>): string {
  return `Plaza ${seat.position}`;
}

export type CharacterChoice = { id: string; name: string };

/**
 * The characters a person can bring to a seat: theirs from the campaign's ruleset. The one already
 * chosen stays in the list even when it is not there, so the choice shows what is really set.
 */
export function characterChoices(
  seat: Pick<Seat, 'characterId' | 'characterName'>,
  owned: readonly CharacterSummary[],
  profileId: string,
): CharacterChoice[] {
  const choices = owned
    .filter((character) => character.profileId === profileId)
    .map(({ id, name }) => ({ id, name }));
  if (seat.characterId === null || choices.some(({ id }) => id === seat.characterId)) {
    return choices;
  }
  return [{ id: seat.characterId, name: seat.characterName ?? NO_CHARACTER_LABEL }, ...choices];
}
