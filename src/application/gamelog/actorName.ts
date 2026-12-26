import type { GameActor } from './GameEvent';

export type NameBook = {
  userId: string;
  ownName: string | null | undefined;
  nameOf(userId: string): string | null | undefined;
  /** A game master has no seat to name them. */
  gmId: string | null;
  companionName(seatId: string): string | null | undefined;
};

const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';
const NARRATOR = 'El máster';
const COMPANION = 'Un compañero';

export function actorName(actor: GameActor, book: NameBook): string {
  if (actor.kind === 'ai_gm') return NARRATOR;
  if (actor.kind === 'companion') return book.companionName(actor.seatId) ?? COMPANION;
  if (actor.userId === book.userId) return book.ownName ?? YOU;
  return book.nameOf(actor.userId) ?? (actor.userId === book.gmId ? NARRATOR : SOMEONE);
}
