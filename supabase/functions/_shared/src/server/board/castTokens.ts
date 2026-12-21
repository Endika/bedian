// Generated from src/server/board/castTokens.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isCastToken, type NewToken, type WantedToken } from './boardBody.ts';
import type { CastCharacter, CastRoster, LoadedBoard } from './ports.ts';

/** A token ready to be made: the character behind it, if any, and what it sees in the dark. */
export type ReadyToken = NewToken & {
  characterId: string | null;
  darkvisionFeet: number;
  portraitAssetId: string | null;
  defaultPortrait: string | null;
};

export type CastTokensError = 'character_not_cast' | 'character_on_board';

const ordinary = (token: NewToken): ReadyToken => ({
  ...token,
  characterId: null,
  darkvisionFeet: 0,
  portraitAssetId: null,
  defaultPortrait: null,
});

const fromCharacter = (
  { x, y }: { x: number; y: number },
  { characterId, name, ownerId, traits, portraitAssetId, defaultPortrait }: CastCharacter,
): ReadyToken => ({
  label: name,
  side: 'party',
  category: traits.category,
  ambientScript: null,
  monsterId: null,
  x,
  y,
  speedFeet: traits.speedFeet,
  hidden: false,
  noticeDc: null,
  ownerId,
  hpCurrent: null,
  hpMax: null,
  characterId,
  darkvisionFeet: traits.darkvisionFeet,
  portraitAssetId,
  defaultPortrait,
});

/**
 * The tokens a game master asks for, as the table makes them. One made from a character takes its
 * name, size, speed and darkvision from the sheet, which only the server reads, and is carried by the
 * person in the seat the character is cast in (the game master for a seat of the AI, so that
 * its companion has a token of the party). The character must be cast at this table and must not
 * be on the board yet (its copies do not count), except in a token that a cut is taking away
 * (`ignoring`). Whatever the game master sent besides the character and the cell is not read.
 */
export async function readyTokens(
  board: LoadedBoard,
  roster: CastRoster,
  wanted: readonly WantedToken[],
  ignoring?: readonly string[],
): Promise<{ ok: true; tokens: ReadyToken[] } | { ok: false; error: CastTokensError }> {
  const plain = wanted.filter((token): token is NewToken => !isCastToken(token));
  if (plain.length === wanted.length) return { ok: true, tokens: plain.map(ordinary) };
  const asked = wanted.filter(isCastToken).map(({ characterId }) => characterId);
  const cast = await roster.castOf(board.campaignId, asked);
  const standing = new Set(
    board.tokens
      .filter(({ id, copyOf }) => copyOf === null && !ignoring?.includes(id))
      .map(({ characterId }) => characterId),
  );
  const placed = new Set<string>();
  const tokens: ReadyToken[] = [];
  for (const token of wanted) {
    if (!isCastToken(token)) {
      tokens.push(ordinary(token));
      continue;
    }
    const found = cast.find(({ characterId }) => characterId === token.characterId);
    if (!found) return { ok: false, error: 'character_not_cast' };
    if (standing.has(found.characterId) || placed.has(found.characterId)) {
      return { ok: false, error: 'character_on_board' };
    }
    placed.add(found.characterId);
    tokens.push(fromCharacter(token, found));
  }
  return { ok: true, tokens };
}
