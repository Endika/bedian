import type { BoardToken } from '../../domain/board/BoardToken';

type VoiceToken = Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'label'>;

/** Who may speak: a token, or `null` for the person themselves. */
export type Voice = { id: string | null; label: string };

/** Who may speak in the chat and who does now; with a single voice there is nothing to ask. */
export type SpeakerChoice = { voices: readonly Voice[]; current: string | null };

/** `aiRuns`: the AI is the game master, so whoever made the table is there to play. */
export type Speaking = { userId: string; isGm: boolean; aiRuns: boolean };

export const GAME_MASTER_VOICE: Voice = { id: null, label: 'Máster' };

/**
 * Who the person may speak as, or `null` when they have no token to speak through. A player voices the party tokens
 * that are theirs; the game master voices any party token and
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
  if (own.length === 0) return null;
  const theirs = tokens.filter((token) => token.ownerId === userId).map(({ id }) => id);
  const played = own.filter(({ id }) => theirs.includes(id as string));
  const chosen = played.find(({ id }) => id === selectedId) ?? played[0];
  const fallback = isGm && !aiRuns ? null : (chosen?.id ?? null);
  const speaking = voices.find(({ id }) => id === picked);
  return { voices, current: speaking ? speaking.id : fallback };
}
