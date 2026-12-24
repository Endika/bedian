import type { PasteSpot } from '../../../domain/board/pastePlan';
import type { BoardGateway } from '../BoardGateway';
import { boardFailureMessage } from '../boardMessages';
import type { Clipboard } from './clipboard';
import { OUT_OF_DATE, type Outcome } from './tableActions';
import { cutDoneMessage, cutFailedMessage, pastedMessage } from './tableMessages';

/** What a paste came to: `pasted` says whether the tokens are on the board, which a cut needs to know to let go of its tokens. */
export type PasteOutcome = Outcome & { pasted: boolean };

type TakeOff = { removed: number; version: number; failure: string | null };

/**
 * Takes the cut tokens off the board they came from, one by one with the version each answer gives. A
 * token that is no longer there is already off. A version that went stale in between (somebody else
 * touched the board) is looked up again and the token tried once more. The first failure stops it,
 * and says why.
 */
async function takeOff(
  gateway: BoardGateway,
  cut: NonNullable<Clipboard['cut']>,
  version: number | null,
): Promise<TakeOff> {
  const fresh = () => gateway.viewAs({ boardId: cut.boardId, viewer: 'gm' });
  let current = version;
  if (current === null) {
    const seen = await fresh();
    if (!seen.ok) return { removed: 0, version: 0, failure: boardFailureMessage(seen) };
    current = seen.value.version;
  }
  let removed = 0;
  for (const tokenId of cut.tokenIds) {
    let reply = await gateway.remove({ boardId: cut.boardId, tokenId, version: current });
    if (!reply.ok && reply.error === 'stale_version') {
      const seen = await fresh();
      if (!seen.ok) return { removed, version: current, failure: boardFailureMessage(seen) };
      reply = await gateway.remove({ boardId: cut.boardId, tokenId, version: seen.value.version });
    }
    if (reply.ok) current = reply.value.version;
    else if (reply.error !== 'token_not_found') {
      return { removed, version: current, failure: boardFailureMessage(reply) };
    }
    removed += 1;
  }
  return { removed, version: current, failure: null };
}

/**
 * Puts the formation on the board in one request, all or none, judged against `version`. A cut takes
 * its tokens off the board of origin only after that has worked: if the paste fails nothing is taken
 * off, and if taking them off fails the paste stays and the message says how far it got.
 */
export async function sendPaste(
  gateway: BoardGateway,
  boardId: string,
  version: number,
  spots: readonly PasteSpot[],
  cut: Clipboard['cut'],
): Promise<PasteOutcome> {
  const here = cut?.boardId === boardId;
  const reply = await gateway.placeMany({
    boardId,
    version,
    ignoring: here ? cut.tokenIds : [],
    tokens: spots.map(({ token, at }) =>
      token.characterId === null
        ? {
            label: token.label,
            side: token.side,
            category: token.category,
            ambientScript: token.ambientScript,
            monsterId: token.monsterId,
            portrait: token.defaultPortrait,
            x: at.x,
            y: at.y,
            speedFeet: token.speedFeet,
            hidden: token.hidden,
            noticeDc: token.noticeDc,
            ownerId: token.ownerId,
          }
        : { characterId: token.characterId, x: at.x, y: at.y },
    ),
  });
  if (!reply.ok) {
    return {
      message: boardFailureMessage(reply),
      reload: OUT_OF_DATE.has(reply.error),
      pasted: false,
    };
  }
  const moved = spots.filter((spot) => spot.moved).length;
  const pasted = pastedMessage(spots.length, moved);
  if (!cut) return { message: pasted, reload: true, version: reply.value.version, pasted: true };
  const taken = await takeOff(gateway, cut, here ? reply.value.version : null);
  const told = taken.failure
    ? cutFailedMessage(taken.removed, cut.tokenIds.length, taken.failure)
    : cutDoneMessage(cut.tokenIds.length);
  return {
    message: `${pasted} ${told}`,
    reload: true,
    version: here ? taken.version : reply.value.version,
    pasted: true,
  };
}
