// Generated from src/server/ai/gmToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { toMapToken } from '../../domain/board/BoardToken.ts';
import { withBreach } from '../../domain/board/breach.ts';
import { doorAtHand, withOpenDoors } from '../../domain/board/doorsOnTheWay.ts';
import type { Cell } from '../../domain/board/edges.ts';
import { passageTo, type Side, wayOutBy } from '../../domain/board/passages.ts';
import type { PatchReply } from '../board/patchHandler.ts';
import type { BoardReader, LoadedBoard } from '../board/ports.ts';
import type { SearchReply } from '../board/searchHandler.ts';
import type { Touch } from '../board/touchHandler.ts';
import { isRealParty } from '../board/transferHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import { isFoeInSight } from '../combat/foesInSight.ts';
import type { Casters } from '../combat/ports.ts';
import type { ApplyReply } from '../rest/restApply.ts';
import type { GiveAward } from './award.ts';
import { castAct, castResult, createCombatTools } from './combatToolRunner.ts';
import type { EndConcentration } from './endConcentration.ts';
import type { ToolCall } from './gmPorts.ts';
import type { GiveHomebrew } from './homebrewGift.ts';
import type { KeepEffect } from './lastingEffectTool.ts';
import { LOCKED_DOOR, type MoveToolDeps, trapData } from './moveTool.ts';
import { oncePerSpell } from './oncePerSpell.ts';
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
    /** Patching a hidden token also shows it. */
    patch(userId: string, body: unknown): Promise<PatchReply>;
    /** The same `requestKey` is the same search. */
    search(board: LoadedBoard, tokenId: string, requestKey: string): Promise<SearchReply>;
    touch: Touch;
    travel(
      userId: string,
      campaignId: string,
      fromBoardId: string,
      placeId: string,
      companionIds: readonly string[],
    ): Promise<TravelReply>;
    /** Null when the party has not been to the place. */
    boardOfPlace(campaignId: string, placeId: string): Promise<string | null>;
    rest(userId: string, body: unknown): Promise<ApplyReply>;
    giveHomebrew: GiveHomebrew;
    award: GiveAward;
    casters: Casters;
    endConcentration: EndConcentration;
    keepEffect: KeepEffect;
    /** Spells whose concentration broke since last asked. */
    lostSpells(campaignId: string): readonly string[];
    combat: AiCombat;
  };

const MAP_ASKED_FOR =
  'the table has been asked for its map and the party will arrive once it is there: narrate that they set out, not that they arrive, with no word of the map or the table, and do not call it again';

const ALREADY_HERE =
  'the party is in that place already: whoever goes further into it walks there with move_token';

const ARRIVED =
  'they stand where the board shows them now, and have gone no further: if they said they went further in, call move_token for each before you tell it';

const WHY_NOT: Readonly<Record<string, string>> = {
  place_has_no_map: MAP_ASKED_FOR,
  already_here: ALREADY_HERE,
};

const SIDES: Readonly<Record<string, Side>> = {
  north: 'top',
  south: 'bottom',
  east: 'right',
  west: 'left',
};

const STOPPED_ON_THE_WAY =
  'the party was stopped before it left this map: narrate what stopped it, and that it is here still';

const OUT_OF_REACH =
  'the character is not next to that cell: send together move_token with "near" and this call again';

const STILL_OUTSIDE =
  'the character has not gone through: if they said so, call move_token to a cell at the other side before you tell it';

const NO_DEATH_SAVE =
  'the server rolls the saving throw against death of whoever is dying as its turn comes, and counts it: roll none, and if the player asks, tell only how whoever is dying looks. If the player said that their turn is over, call end_turn';

const NO_WALL =
  'nothing stands between those two cells, or they are more than 6 cells apart: give a cell at each side of the wall';

/** The same use cases as a person, so the model is held to the same rules. */
export function createToolRunner(deps: ToolRunnerDeps): ToolRunner {
  const combatTools = createCombatTools(deps.combat, deps.newId);
  const spawn = createSpawnTool(deps);

  const keyOf = createKeyOf(deps);
  const targets = createToolTargets(deps.boards);
  const { boardOf, onToken } = targets;

  const fight: ToolRunner = async (context, call) =>
    (await combatTools(context, call)) ?? fail(call, 'not_available_yet');

  const { requestRoll, rollEffect } = createRollTools(deps, targets, keyOf, fight);

  const askForRoll: ToolRunner = async (context, call) =>
    call.args.check === 'death' && (await deps.combats.current(context.campaignId)) !== null
      ? fail(call, 'rolled_by_the_server', {}, NO_DEATH_SAVE)
      : requestRoll(context, call);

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

  const touch = onToken(async (_, call, board, token) => {
    const { x, y } = call.args as Record<'x' | 'y', number>;
    const at = { x, y };
    const door = doorAtHand(board.map, toMapToken(token), at);
    if (door?.state === 'locked') return fail(call, 'door_locked', {}, LOCKED_DOOR);
    let touched = board;
    if (door) {
      const map = withOpenDoors(board.map, [door.edge]);
      const opened = await deps.changeMap(board, map);
      if (!opened.ok) return fail(call, opened.error);
      touched = { ...board, map, version: opened.version };
    }
    const reply = await deps.touch(touched, token, at);
    if (!reply.ok) return fail(call, reply.error, {}, OUT_OF_REACH);
    return succeed(call, {
      done: true,
      ...(door ? { doorOpened: true, doorNote: STILL_OUTSIDE } : {}),
      ...trapData(reply.trap),
    });
  });

  const spawnToken: ToolRunner = async (context, call) => {
    const board = await boardOf(context);
    return board ? spawn(context, call, board) : fail(call, 'board_not_found');
  };

  async function breakWall(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const board = await boardOf(context);
    if (!board) return fail(call, 'board_not_found');
    const { x, y, toX, toY, wide } = call.args as Record<string, number>;
    const cells = [
      { x, y },
      { x: toX, y: toY },
    ] as [Cell, Cell];
    const map = withBreach(board.map, ...cells, Boolean(wide));
    if (!map) return fail(call, 'no_wall', {}, NO_WALL);
    const reply = await deps.changeMap(board, map);
    return reply.ok ? succeed(call, { version: reply.version }) : fail(call, reply.error);
  }

  const walk = createWalkTool(deps, targets);

  /**
   * Whoever leads walks to the way the party knows, else to that side of the map, unless they flee a
   * combat. Null when nothing stops it.
   */
  async function stoppedLeaving(context: ToolContext, call: ToolCall): Promise<ToolResult | null> {
    const side = SIDES[call.args.leaveBy as string];
    const board = await boardOf(context);
    const lead = board?.tokens.find(isRealParty);
    if (!lead) return null;
    const { map, tokens } = board as LoadedBoard;
    const there = await deps.boardOfPlace(context.campaignId, call.args.placeId as string);
    const known = there && passageTo(map, there);
    const out = known || (side ? wayOutBy(map, lead, side, tokens) : null);
    // Stryker disable next-line ConditionalExpression: equivalent, a walk to nowhere is refused
    if (!out) return null;
    if ((await deps.combats.current(context.campaignId)) !== null) return null;
    const { data } = await walk(context, { ...call, args: { tokenId: lead.id, ...out } });
    return data.stopped === true
      ? fail(call, 'stopped_on_the_way', data, STOPPED_ON_THE_WAY)
      : null;
  }

  async function goToPlace(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const stopped = await stoppedLeaving(context, call);
    if (stopped) return stopped;
    const reply = await deps.travel(
      context.userId,
      context.campaignId,
      context.boardId,
      call.args.placeId as string,
      (call.args.companionIds ?? []) as string[],
    );
    if (!reply.ok) {
      return fail(call, reply.error, {}, WHY_NOT[reply.error]);
    }
    return succeed(call, {
      boardId: reply.boardId,
      created: reply.created,
      moved: reply.moved,
      whereNote: ARRIVED,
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

  /** Outside a combat nobody saves or takes damage, so the spell waits for it. */
  async function castSpell(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const [board, combat] = await Promise.all([
      boardOf(context),
      deps.combats.current(context.campaignId),
    ]);
    const {
      characterId,
      spellId,
      level,
      metamagic,
      targetIds = [],
    } = call.args as {
      characterId: string;
      spellId: string;
      level?: number;
      metamagic?: string;
      targetIds?: string[];
    };
    const caster = board?.tokens.find(
      (token) => token.characterId === characterId && token.copyOf === null,
    );
    if (caster) {
      const { campaignId } = context;
      const key = context.callKey ?? deps.newId();
      const read = await deps.casters.ready(campaignId, characterId, {
        spellId,
        level,
        metamagic,
      });
      // Whatever else it is refused for, the act says: a cast tried again finds its slot spent.
      if (combat !== null && (read.ok || read.error !== 'not_direct')) {
        return castResult(
          call,
          await deps.combat.act(campaignId, key, caster.id, castAct(call.args)),
        );
      }
      if (read.ok && read.spell.effect.kind === 'heal') {
        const cast = { kind: 'cast', tokenId: caster.id, spellId, targetIds } as const;
        return castResult(
          call,
          await deps.combat.effect(
            campaignId,
            key,
            level === undefined ? cast : { ...cast, level },
          ),
        );
      }
    }
    const beforeCombat = combat === null && board?.tokens.some(isFoeInSight) === true;
    return deps.award(context, call, await keyOf(context), beforeCombat);
  }

  const tools: ReadonlyMap<string, ToolRunner> = new Map([
    ['move_token', walk],
    ['reveal', reveal],
    ['break_wall', breakWall],
    ['touch', touch],
    ['spawn_token', spawnToken],
    ['search', search],
    ['request_roll', askForRoll],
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

  return oncePerSpell(async (context, call) => {
    const result = await run(context, call);
    if (!result.ok) return result;
    const lost = deps.lostSpells(context.campaignId);
    return lost.length === 0
      ? result
      : { ...result, data: { ...result.data, concentrationLost: lost.join(', ') } };
  });
}
