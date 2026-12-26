// Generated from src/server/ai/gmToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { PatchReply } from '../board/patchHandler.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import type { SearchReply } from '../board/searchHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import { isFoeInSight } from '../combat/foesInSight.ts';
import type { ApplyReply } from '../rest/restApply.ts';
import type { GiveAward } from './award.ts';
import { createCombatTools } from './combatToolRunner.ts';
import type { EndConcentration } from './endConcentration.ts';
import type { ToolCall } from './gmPorts.ts';
import type { GiveHomebrew } from './homebrewGift.ts';
import type { KeepEffect } from './lastingEffectTool.ts';
import type { MoveToolDeps } from './moveTool.ts';
import type { TravelReply } from './placeTravel.ts';
import { bringsDice, createRollTools, type RollToolDeps } from './rollTools.ts';
import { createSpawnTool, type SpawnToolDeps } from './spawnTool.ts';
import { fail, succeed, type ToolContext, type ToolResult, type ToolRunner } from './toolResult.ts';
import { type CallKeyDeps, createKeyOf, createToolTargets } from './toolTargets.ts';
import { createWalkTool } from './walkTool.ts';

export type ToolRunnerDeps = MoveToolDeps &
  SpawnToolDeps &
  RollToolDeps &
  CallKeyDeps & {
    boards: BoardReader;
    /** The use case that changes a token, which shows a hidden one. */
    patch(userId: string, body: unknown): Promise<PatchReply>;
    /** A search on purpose with a token of the board, as the seat that plays this runner; the same key is the same search. */
    search(board: LoadedBoard, tokenId: string, requestKey: string): Promise<SearchReply>;
    /** Takes the table to a place of the dossier and brings the party along, as the game master. */
    travel(
      userId: string,
      campaignId: string,
      fromBoardId: string,
      placeId: string,
      companionIds: readonly string[],
    ): Promise<TravelReply>;
    /** The use case of the rest the game master's own button goes through. */
    rest(userId: string, body: unknown): Promise<ApplyReply>;
    /** Makes an item for a character and leaves it for its player. */
    giveHomebrew: GiveHomebrew;
    /** Gives a character coins or things of the story, or takes them away. */
    award: GiveAward;
    endConcentration: EndConcentration;
    /** Writes down what a spell that is kept up does as the turns go by. */
    keepEffect: KeepEffect;
    /** The spells of concentration that broke in the campaign since it was last asked. */
    lostSpells(campaignId: string): readonly string[];
    /** What the AI does in a combat and to its creatures, through the use cases of the combat. */
    combat: AiCombat;
  };

/** What the model reads when the place has no map, so that the story does not stop for it. */
const MAP_ASKED_FOR =
  'the table has been asked for its map and the party will arrive once it is there: narrate that they set out, not that they arrive, with no word of the map or the table, and do not call it again';

/**
 * Runs the calls of the game master through the same use cases a person goes through, as the
 * campaign's game master: nothing is written here, so every rule they enforce holds for the model too.
 * A tool that nobody runs answers `not_available_yet`, which the model reads as a refusal.
 */
export function createToolRunner(deps: ToolRunnerDeps): ToolRunner {
  const combatTools = createCombatTools(deps.combat, deps.newId);
  const spawn = createSpawnTool(deps);

  const keyOf = createKeyOf(deps);
  const targets = createToolTargets(deps.boards);
  const { boardOf, onToken } = targets;

  const fight: ToolRunner = async (context, call) =>
    (await combatTools(context, call)) ?? fail(call, 'not_available_yet');

  const { requestRoll, rollEffect } = createRollTools(deps, targets, keyOf, fight);

  const reveal = onToken(async (context, call, board, token) => {
    if (!token.hidden) return fail(call, 'not_hidden');
    const reply = await deps.patch(context.userId, {
      boardId: board.id,
      tokenId: token.id,
      version: board.version,
      hidden: false,
    });
    return reply.ok ? succeed(call, { version: reply.version }) : fail(call, reply.error);
  });

  const spawnToken: ToolRunner = async (context, call) => {
    const board = await boardOf(context);
    return board ? spawn(context, call, board) : fail(call, 'board_not_found');
  };

  async function goToPlace(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reply = await deps.travel(
      context.userId,
      context.campaignId,
      context.boardId,
      call.args.placeId as string,
      (call.args.companionIds ?? []) as string[],
    );
    if (!reply.ok) {
      return fail(
        call,
        reply.error,
        {},
        reply.error === 'place_has_no_map' ? MAP_ASKED_FOR : undefined,
      );
    }
    return succeed(call, {
      boardId: reply.boardId,
      created: reply.created,
      moved: reply.moved,
      ...(reply.stayed === undefined ? {} : { stayed: reply.stayed }),
      ...reply.prepared,
    });
  }

  async function search(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await boardOf(context);
    if (!board) return fail(call, 'board_not_found');
    const reply = await deps.search(board, call.args.tokenId as string, await keyOf(context));
    if (!reply.ok) return fail(call, reply.error);
    return succeed(call, { total: reply.total, found: reply.found });
  }

  /** Rests the party through the rest use case, which decides alone who rests, rolls every die and refuses a combat or a day that is over. */
  async function rest(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reply = await deps.rest(context.userId, {
      campaignId: context.campaignId,
      requestKey: await keyOf(context),
      day: call.args.day,
      kind: call.args.kind,
      ...(call.args.days === undefined ? {} : { days: call.args.days }),
      ...(call.args.interrupted === undefined ? {} : { interrupted: call.args.interrupted }),
    });
    return reply.ok ? succeed(call, { day: reply.day }) : fail(call, reply.error);
  }

  async function giveHomebrew(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    return deps.giveHomebrew(context, call, await keyOf(context));
  }

  async function award(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    return deps.award(context, call, await keyOf(context));
  }

  /** A spell that harms and opens a fight waits for the combat: out of one nobody saves nor takes its damage. */
  async function castSpell(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const [board, combat] = await Promise.all([
      boardOf(context),
      deps.combats.current(context.campaignId),
    ]);
    const beforeCombat = combat === null && board?.tokens.some(isFoeInSight) === true;
    return deps.award(context, call, await keyOf(context), beforeCombat);
  }

  const tools: ReadonlyMap<string, ToolRunner> = new Map([
    ['move_token', createWalkTool(deps, targets)],
    ['reveal', reveal],
    ['spawn_token', spawnToken],
    ['search', search],
    ['request_roll', requestRoll],
    ['go_to_place', goToPlace],
    ['rest', rest],
    ['give_homebrew', giveHomebrew],
    ['give_item', award],
    ['take_item', award],
    ['change_coins', award],
    ['cast_spell', castSpell],
    ['end_concentration', (context, call) => deps.endConcentration(context, call)],
    ['lasting_effect', onToken((_, call, _board, token) => deps.keepEffect(call, token))],
    ['recover_magic', award],
    ['use_sorcery_points', award],
  ]);

  const run: ToolRunner = async (context, call) => {
    const tool = tools.get(call.name);
    if (tool) return tool(context, call);
    return bringsDice(call) ? rollEffect(context, call) : fight(context, call);
  };

  return async (context, call) => {
    const result = await run(context, call);
    if (!result.ok) return result;
    const lost = deps.lostSpells(context.campaignId);
    return lost.length === 0
      ? result
      : { ...result, data: { ...result.data, concentrationLost: lost.join(', ') } };
  };
}
