import type { GameActor } from './GameEvent';

export type NameBook = {
  /** The person looking at the table. */
  userId: string;
  /** What that person is called at the table, if they have said. */
  ownName: string | null | undefined;
  /** What another member is called, if known. */
  nameOf(userId: string): string | null | undefined;
  /** Who directs the table, once known: a game master has no seat to be called by. */
  gmId: string | null;
  /** What the character of a companion's seat is called, if known. */
  companionName(seatId: string): string | null | undefined;
};

const YOU = 'Tú';
const SOMEONE = 'Alguien de la mesa';
const NARRATOR = 'El máster';
const COMPANION = 'Un compañero';

/** How the chat calls whoever wrote or did something. */
export function actorName(actor: GameActor, book: NameBook): string {
  if (actor.kind === 'ai_gm') return NARRATOR;
  if (actor.kind === 'companion') return book.companionName(actor.seatId) ?? COMPANION;
  if (actor.userId === book.userId) return book.ownName ?? YOU;
  return book.nameOf(actor.userId) ?? (actor.userId === book.gmId ? NARRATOR : SOMEONE);
}
