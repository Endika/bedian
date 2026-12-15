import { isUuid } from '../ids';
import { type GmBody, parseGmBody } from './gmBody';

export type CompanionBody = GmBody & { companionId: string };

/** Reads the body of a companion turn, or returns null. Only the known fields are read; the input is read as the game master's is. */
export function parseCompanionBody(body: unknown): CompanionBody | null {
  const turn = parseGmBody(body);
  if (turn === null) return null;
  const { companionId } = body as Record<string, unknown>;
  if (!isUuid(companionId)) return null;
  return { ...turn, companionId: companionId.toLowerCase() };
}
