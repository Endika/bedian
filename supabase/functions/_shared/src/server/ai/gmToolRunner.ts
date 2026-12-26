// Generated from src/server/ai/gmToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type BoardToken, isShownToPlayers, shownToPlayers } from '../../domain/board/BoardToken.ts';
import { isBareCheck, withCheckBonus } from '../../domain/dice/checkSpec.ts';
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { PatchReply } from '../board/patchHandler.ts';
import type { BoardStore, LoadedBoard } from '../board/ports.ts';
import type { SearchReply } from '../board/searchHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import { isFoeInSight } from '../combat/foesInSight.ts';
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import { MAX_PURPOSE_LENGTH } from '../dice/rollBody.ts';
import type { RollReply } from '../dice/rollHandler.ts';
import type { ApplyReply } from '../rest/restApply.ts';
import type { GiveAward } from './award.ts';
import { createCombatTools } from './combatToolRunner.ts';
import type { EndConcentration } from './endConcentration.ts';
import type { ToolCall } from './gmPorts.ts';
import type { GiveHomebrew } from './homebrewGift.ts';
import type { KeepEffect } from './lastingEffectTool.ts';
import { createMoveTool, type MoveToolDeps } from './moveTool.ts';
import type { TravelReply } from './placeTravel.ts';
import { createSpawnTool, type SpawnToolDeps } from './spawnTool.ts';
import { fail, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

export type { ToolContext, ToolResult } from './toolResult.ts';

export type ToolRunner = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;

export type CheckBonusSource = {
  /** What a character adds to each check it can make: a skill, an ability or, as `save-` and the ability, a saving throw. Throws when its sheet cannot be read. */
  of(profileId: string, characterId: string): Promise<ReadonlyMap<string, number>>;
};

export type ToolRunnerDeps = MoveToolDeps &
  SpawnToolDeps & {
    boards: BoardStore;
    /** The use case that changes a token, which shows a hidden one. */
    patch(userId: string, body: unknown): Promise<PatchReply>;
    /** A search on purpose with a token of the board, as the seat that plays this runner; the same key is the same search. */
    search(board: LoadedBoard, tokenId: string, requestKey: string): Promise<SearchReply>;
    /** The roll use case. */
    roll(userId: string, body: unknown): Promise<RollReply>;
    checks: CheckBonusSource;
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
    newId(): string;
    /** Makes the key of a call that has a name the same every time it is made. */
    sha256: Sha256;
  };

/** What the model reads when the place has no map, so that the story does not stop for it. */
const MAP_ASKED_FOR =
  'the table has been asked for its map and the party will arrive once it is there: narrate that they set out, not that they arrive, with no word of the map or the table, and do not call it again';

/** Whether a walk left the token where it was sent. */
const isThere = (walked: ToolResult): boolean =>
  walked.ok ? walked.data.stopped !== true : walked.code === 'already_there';

const ONE_BY_ONE =
  'in a combat each one walks in its own turn: send the call again with no "withIds"';

/** What the table reads the dice of an effect were for. */
const ROLLED_FOR: Readonly<Record<string, string>> = { heal: 'Curación', apply_damage: 'Daño' };

const CHECK_MISSING =
  'a check or a saving throw is rolled with the bonus of the sheet: send in "check" what it is of and the server adds it';

const FIXED_IN_SECRET =
  'the group does not see it, and dice are rolled in sight: send the average of the dice as "amount"';

/**
 * Runs the calls of the game master through the same use cases a person goes through, as the
 * campaign's game master: nothing is written here, so every rule they enforce holds for the model too.
 * A tool that nobody runs answers `not_available_yet`, which the model reads as a refusal.
 */
export function createToolRunner(deps: ToolRunnerDeps): ToolRunner {
  const combatTools = createCombatTools(deps.combat, deps.newId);
  const walk = createMoveTool(deps);
  const spawn = createSpawnTool(deps);

  /** The key of what the call rolls or writes. */
  const keyOf = async ({ callKey }: ToolContext, part = ''): Promise<string> =>
    callKey === undefined ? deps.newId() : uuidFromKey(deps.sha256, `${callKey}${part}`, 0);

  const fight: ToolRunner = async (context, call) =>
    (await combatTools(context, call)) ?? fail(call, 'not_available_yet');

  async function boardOf({ boardId, campaignId }: ToolContext): Promise<LoadedBoard | null> {
    const board = await deps.boards.load(boardId);
    return board?.campaignId === campaignId ? board : null;
  }

  /** A tool that works on the token the call names, on the board as it is now. */
  const onToken =
    (
      tool: (
        context: ToolContext,
        call: ToolCall,
        board: LoadedBoard,
        token: BoardToken,
      ) => Promise<ToolResult>,
    ): ToolRunner =>
    async (context, call) => {
      const board = await boardOf(context);
      if (!board) return fail(call, 'board_not_found');
      const token = board.tokens.find(({ id }) => id === call.args.tokenId);
      return token ? tool(context, call, board, token) : fail(call, 'token_not_found');
    };

  /**
   * Walks the token of the call and then, one after another, those of `withIds` to its side, or behind one that has
   * come when there is no room left there. Nobody follows one that was stopped on the way.
   */
  async function walkTogether(
    context: ToolContext,
    call: ToolCall,
    board: LoadedBoard,
    token: BoardToken,
  ): Promise<ToolResult> {
    const others = new Set(call.args.withIds as string[] | undefined);
    others.delete(token.id);
    if (others.size === 0) return walk(context, call, board, token);
    if ((await deps.combats.current(context.campaignId)) !== null) {
      return fail(call, 'one_by_one', {}, ONE_BY_ONE);
    }
    const led = await walk(context, call, board, token);
    if (!isThere(led)) return led;
    const there = [token.id];
    const follows = async (now: LoadedBoard, other: BoardToken): Promise<boolean> => {
      for (const near of there) {
        const key = context.callKey && `${context.callKey}:${other.id}:${near}`;
        const follow = { ...call, args: { tokenId: other.id, near } };
        const walked = await walk({ ...context, callKey: key }, follow, now, other);
        if (walked.ok || walked.code !== 'no_route_near') return isThere(walked);
      }
      return false;
    };
    const came: string[] = [];
    const leftBehind: string[] = [];
    for (const id of others) {
      const now = await boardOf(context);
      const other = now?.tokens.find((one) => one.id === id);
      if (now && other && (await follows(now, other))) {
        there.push(id);
        came.push(other.label);
      } else {
        leftBehind.push(other?.label ?? id);
      }
    }
    return succeed(call, {
      ...led.data,
      ...(came.length > 0 && { came: came.join(', ') }),
      ...(leftBehind.length > 0 && { leftBehind: leftBehind.join(', ') }),
    });
  }

  /** Moves a token and tells whom the party sees because of it, whom the scene the model read does not list. */
  const moveToken = onToken(async (context, call, board, token) => {
    const before = new Set(board.tokens.filter(isShownToPlayers).map(({ id }) => id));
    const moved = await walkTogether(context, call, board, token);
    if (!moved.ok) return moved;
    const after = await boardOf(context);
    const found = after?.tokens.filter((other) => isShownToPlayers(other) && !before.has(other.id));
    if (!found?.length) return moved;
    const nowInSight = JSON.stringify(
      found.map((other) => ({ id: other.id, label: shownToPlayers(other, null).label })),
    );
    return succeed(call, { ...moved.data, nowInSight });
  });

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

  async function requestRoll(context: ToolContext, call: ToolCall): Promise<ToolResult> {
    const reason = call.args.reason as string;
    if ([...reason].length > MAX_PURPOSE_LENGTH) {
      return fail(
        call,
        'reason_too_long',
        {},
        `reason must be at most ${MAX_PURPOSE_LENGTH} characters`,
      );
    }
    const board = await boardOf(context);
    const roller = board?.tokens.find(
      ({ id, characterId, side }) =>
        side === 'party' && [id, characterId].includes(call.args.characterId as string),
    );
    let spec = call.args.dice as string;
    const { check } = call.args;
    if (board && roller?.characterId) {
      if (check !== undefined) {
        const bonuses = await deps.checks.of(board.profileId, roller.characterId);
        const bonus = bonuses.get(check as string);
        if (bonus === undefined) {
          return fail(
            call,
            'unknown_check',
            {},
            `"check" is one of ${[...bonuses.keys()].join(', ')}`,
          );
        }
        spec = withCheckBonus(spec, bonus);
      } else if (isBareCheck(spec)) {
        return fail(call, 'check_missing', {}, CHECK_MISSING);
      }
    }
    const named = roller ? `${roller.label}: ${reason}` : reason;
    const reply = await deps.roll(context.userId, {
      campaignId: context.campaignId,
      spec,
      purpose: [...named].length > MAX_PURPOSE_LENGTH ? reason : named,
      requestKey: await keyOf(context),
      ...(call.args.visibility === undefined ? {} : { visibility: call.args.visibility }),
    });
    if (!reply.ok) return fail(call, reply.error);
    const { roll } = reply;
    return succeed(call, {
      rollId: roll.id,
      visibility: roll.visibility,
      total: roll.total,
      success: roll.success,
    });
  }

  /** An effect with its dice rolled before the table: the model never makes up what they gave. */
  const withRolledAmount = onToken(async (context, call, _board, token) => {
    if (!isShownToPlayers(token)) return fail(call, 'token_hidden', {}, FIXED_IN_SECRET);
    const { dice, ...args } = call.args;
    const reply = await deps.roll(context.userId, {
      campaignId: context.campaignId,
      spec: dice,
      purpose: `${ROLLED_FOR[call.name]}: ${shownToPlayers(token, null).label}`,
      requestKey: await keyOf(context, ':dice'),
    });
    if (!reply.ok) return fail(call, reply.error);
    const amount = Math.max(1, Number(reply.roll.total));
    return fight(context, { ...call, args: { ...args, amount } });
  });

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
    ['move_token', moveToken],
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
    return call.name in ROLLED_FOR && call.args.dice !== undefined
      ? withRolledAmount(context, call)
      : fight(context, call);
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
