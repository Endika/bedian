import type { BoardToken } from '../../domain/board/BoardToken';

type VoiceToken = Pick<BoardToken, 'id' | 'side' | 'ownerId' | 'characterId' | 'label'>;

/** Who may speak: a token, or `null` for the person themselves. */
export type Voice = { id: string | null; label: string };

/** Who may speak in the chat and who does now; with a single voice there is nothing to ask. */
export type SpeakerChoice = { voices: readonly Voice[]; current: string | null };

/**
 * `aiRuns`: the AI is the game master, so whoever made the table is there to play. `turnOf` are the tokens of the turn
 * of a combat, or none out of one. `companions` are the characters the AI plays, whoever owns them.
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
 * Who the person may speak as, or `null` when they have no token to speak through. A player voices the party tokens
 * that are theirs; the game master voices any party token and
 * may also speak as themselves, which is what they do until they pick one, unless the AI runs the table
 * and they have a character in it. Until then a player speaks as whichever of theirs has the turn. `picked` is undefined until somebody picks.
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
