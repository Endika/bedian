import { type Castable, SEAT_LIMIT, type Seat, type SeatCharacter } from './CampaignSeats';

export const FREE_SEAT_LABEL = 'Plaza libre';
export const AI_SEAT_LABEL = 'Compañero IA';
const UNNAMED_PERSON = 'Alguien';

export function occupantLabel(seat: Seat): string {
  if (seat.controller === 'ai') return AI_SEAT_LABEL;
  if (seat.userId === null) return FREE_SEAT_LABEL;
  const name = seat.displayName ?? UNNAMED_PERSON;
  return seat.isMe ? `${name} (tú)` : name;
}

export function isFreePersonSeat(seat: Seat): boolean {
  return seat.controller === 'player' && seat.userId === null;
}

export function isTakenPersonSeat(seat: Seat): boolean {
  return seat.controller === 'player' && seat.userId !== null;
}

export function sitsAtTable(seats: readonly Pick<Seat, 'isMe'>[]): boolean {
  return seats.some(({ isMe }) => isMe);
}

export function isFull(seats: readonly Seat[]): boolean {
  return seats.length >= SEAT_LIMIT;
}

export function seatName(seat: Pick<Seat, 'position'>): string {
  return `Plaza ${seat.position}`;
}

export function principalOf(seat: Pick<Seat, 'characters'>): SeatCharacter | null {
  return seat.characters.find(({ principal }) => principal) ?? null;
}

export function isCastable(seat: Seat): boolean {
  return !isFreePersonSeat(seat);
}

export function castableIn(
  seat: Pick<Seat, 'id'>,
  seats: readonly Pick<Seat, 'characters'>[],
  castable: readonly Castable[],
): Castable[] {
  const cast = new Set(seats.flatMap(({ characters }) => characters.map(({ id }) => id)));
  return castable.filter(({ seatId, characterId }) => seatId === seat.id && !cast.has(characterId));
}

/** The gm casts their own seat like any other. */
export function picksOwnCharacter(seat: Seat, isGm: boolean): boolean {
  return !isGm && seat.isMe && seat.controller === 'player';
}

export function pickableIn<Sheet extends { id: string }>(
  sheets: readonly Sheet[],
  seat: Pick<Seat, 'id'>,
  seats: readonly Pick<Seat, 'id' | 'characters'>[],
): Sheet[] {
  const cast = new Set(
    seats
      .filter((other) => other.id !== seat.id)
      .flatMap((other) => other.characters.map(({ id }) => id)),
  );
  return sheets.filter(({ id }) => !cast.has(id));
}
