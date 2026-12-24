// Generated from src/server/ai/spawnTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { DEFAULT_SPEED_FEET, isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { roomNear } from '../../domain/board/encounter/placePieces.ts';
import { categoryOfMonster } from '../../domain/board/monsterCategory.ts';
import type { PlaceManyReply } from '../board/placeManyHandler.ts';
import type { LoadedBoard } from '../board/ports.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

export type SpawnToolDeps = {
  /** The creature of a rule profile that goes by that name, or null. */
  creatureCalled(
    profileId: string,
    name: string,
  ): Promise<{ id: string; sizes: readonly string[]; speaks: boolean } | null>;
  /** The use case that puts several tokens on a board. */
  placeMany(userId: string, body: unknown): Promise<PlaceManyReply>;
};

const onBoard = (tokenId: string) =>
  `token ${tokenId} of the board has that name already: act with it, calling reveal first if it is hidden, or give another name to somebody else`;
const NO_CREATURE =
  'the rules have no creature with that name: send the name of another one like it';
const FOE_WITHOUT_CREATURE = 'a foe needs "creature", the rules it fights by';

/** Puts somebody new on the board, as near as there is room to the cell the call names and on its side of the walls. */
export function createSpawnTool({ creatureCalled, placeMany }: SpawnToolDeps) {
  return async (context: ToolContext, call: ToolCall, board: LoadedBoard): Promise<ToolResult> => {
    const { side, label, creature: called } = call.args;
    const same = (label as string).toLowerCase();
    const standing = board.tokens.find((token) => token.label.toLowerCase() === same);
    if (standing) return fail(call, 'already_on_board', {}, onBoard(standing.id));
    const creature =
      called === undefined ? null : await creatureCalled(board.profileId, called as string);
    if (called !== undefined && !creature) return fail(call, 'creature_not_found', {}, NO_CREATURE);
    if (side === 'foe' && !creature)
      return fail(call, 'foe_needs_creature', {}, FOE_WITHOUT_CREATURE);

    const category = creature ? categoryOfMonster(creature) : 'medium';
    const cell = roomNear(board.map, board.tokens, category, {
      x: call.args.x as number,
      y: call.args.y as number,
    });
    if (!cell) return fail(call, 'no_room');
    const put = await placeMany(context.userId, {
      boardId: board.id,
      version: board.version,
      tokens: [
        {
          ...cell,
          label,
          side,
          category,
          monsterId: creature?.id ?? null,
          portrait: call.args.portrait ?? null,
          speedFeet: DEFAULT_SPEED_FEET,
          hidden: false,
        },
      ],
    });
    if (!put.ok) return fail(call, put.error);
    const [tokenId] = put.tokenIds as [string];
    const inSight = put.tokens.some((token) => token.id === tokenId && isShownToPlayers(token));
    return succeed(call, {
      tokenId,
      inSight,
      ...(inSight ? cell : {}),
      maySpeak: creature?.speaks ?? true,
    });
  };
}
