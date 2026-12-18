import type { BoardToken } from '../../domain/board/BoardToken';

type VoiceToken = Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'label'>;

/** Who may speak: a token, or `null` for the person themselves. */
export type Voice = { id: string | null; label: string };

/** The picker of the chat: who may speak and who does now. */
export type SpeakerChoice = { voices: readonly Voice[]; current: string | null };

export type Speaking = { userId: string; isGm: boolean };

export const GAME_MASTER_VOICE: Voice = { id: null, label: 'Máster' };

/**
 * What the picker offers, or `null` when there is nothing to pick. A player voices the party tokens
 * that are theirs and is asked only with more than one; the game master voices any party token and
 * may also speak as themselves, which is what they do until they pick one.
 */
export function speakerChoice(
  tokens: readonly VoiceToken[],
  { userId, isGm }: Speaking,
  picked: string | null,
  selectedId: string | null,
): SpeakerChoice | null {
  const own = tokens
    .filter((token) => token.side === 'party' && (isGm || token.ownerId === userId))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, label }): Voice => ({ id, label }));
  const voices = isGm ? [GAME_MASTER_VOICE, ...own] : own;
  if (own.length < (isGm ? 1 : 2)) return null;
  const has = (id: string | null) => voices.some((voice) => voice.id === id);
  const first = (own[0] as Voice).id;
  const fallback = isGm ? null : has(selectedId) ? selectedId : first;
  return { voices, current: has(picked) ? picked : fallback };
}
