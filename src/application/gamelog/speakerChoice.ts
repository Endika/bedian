import type { BoardToken } from '../../domain/board/BoardToken';

type VoiceToken = Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'label'>;

/** Who may speak: a token, or `null` for the person themselves. */
export type Voice = { id: string | null; label: string };

/** The picker of the chat: who may speak and who does now. */
export type SpeakerChoice = { voices: readonly Voice[]; current: string | null };

/** `aiRuns`: the AI is the game master, so whoever made the table is there to play. */
export type Speaking = { userId: string; isGm: boolean; aiRuns: boolean };

export const GAME_MASTER_VOICE: Voice = { id: null, label: 'Máster' };

/**
 * What the picker offers, or `null` when there is nothing to pick. A player voices the party tokens
 * that are theirs and is asked only with more than one; the game master voices any party token and
 * may also speak as themselves, which is what they do until they pick one, unless the AI runs the table
 * and they have a character in it. `picked` is undefined until somebody picks.
 */
export function speakerChoice(
  tokens: readonly VoiceToken[],
  { userId, isGm, aiRuns }: Speaking,
  picked: string | null | undefined,
  selectedId: string | null,
): SpeakerChoice | null {
  const own = tokens
    .filter((token) => token.side === 'party' && (isGm || token.ownerId === userId))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, label }): Voice => ({ id, label }));
  const voices = isGm ? [GAME_MASTER_VOICE, ...own] : own;
  if (own.length < (isGm ? 1 : 2)) return null;
  const has = (id: string | null) => voices.some((voice) => voice.id === id);
  const theirs = tokens.filter((token) => token.ownerId === userId).map(({ id }) => id);
  const played = own.filter(({ id }) => id !== null && theirs.includes(id));
  const chosen = played.find(({ id }) => id === selectedId) ?? played[0];
  const fallback = isGm && !aiRuns ? null : (chosen?.id ?? null);
  return { voices, current: picked !== undefined && has(picked) ? picked : fallback };
}
