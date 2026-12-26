import type { BoardToken } from '../../domain/board/BoardToken';

type VoiceToken = Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'characterId' | 'label'>;

/** Null is the person themselves. */
export type Voice = { id: string | null; label: string };

export type SpeakerChoice = { voices: readonly Voice[]; current: string | null };

/**
 * `aiRuns`: the table's maker is there to play. `turnOf`: tokens in turn. `companions`: AI played
 * characters, whoever owns them.
 */
export type Speaking = {
  userId: string;
  isGm: boolean;
  aiRuns: boolean;
  turnOf: readonly string[];
  companions: readonly string[];
};

export const GAME_MASTER_VOICE: Voice = { id: null, label: 'Máster' };

/**
 * Null without a token. Players voice their party tokens, the one in turn until they pick. The game
 * master voices any or themselves (default, unless the AI runs and they have a character).
 */
export function speakerChoice(
  tokens: readonly VoiceToken[],
  { userId, isGm, aiRuns, turnOf, companions }: Speaking,
  picked: string | null | undefined,
  selectedId: string | null,
): SpeakerChoice | null {
  const own = tokens
    .filter((token) => token.side === 'party' && (isGm || token.ownerId === userId))
    .sort((a, b) => a.id.localeCompare(b.id))
    .map(({ id, label }): Voice => ({ id, label }));
  const voices = isGm ? [GAME_MASTER_VOICE, ...own] : own;
  if (own.length === 0) return null;
  const theirs = tokens
    .filter(
      ({ ownerId, characterId }) =>
        ownerId === userId && !companions.some((id) => id === characterId),
    )
    .map(({ id }) => id);
  const played = own.filter(({ id }) => theirs.includes(id as string));
  const inTurn = played.filter(({ id }) => turnOf.includes(id as string));
  const eligible = inTurn.length > 0 ? inTurn : played;
  const chosen = eligible.find(({ id }) => id === selectedId) ?? eligible[0];
  const fallback = isGm && !aiRuns ? null : (chosen?.id ?? null);
  const speaking = voices.find(({ id }) => id === picked);
  return { voices, current: speaking ? speaking.id : fallback };
}
