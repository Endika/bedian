// Generated from src/server/ai/rollTools.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isShownToPlayers, shownToPlayers } from '../../domain/board/BoardToken.ts';
import { isBareCheck, withCheckBonus } from '../../domain/dice/checkSpec.ts';
import { MAX_PURPOSE_LENGTH } from '../dice/rollBody.ts';
import type { RollReply } from '../dice/rollHandler.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolContext, type ToolResult, type ToolRunner } from './toolResult.ts';
import type { KeyOf, ToolTargets } from './toolTargets.ts';

export type CheckBonusSource = {
  /** What a character adds to each check it can make: a skill, an ability or, as `save-` and the ability, a saving throw. Throws when its sheet cannot be read. */
  of(profileId: string, characterId: string): Promise<ReadonlyMap<string, number>>;
};

export type RollToolDeps = {
  /** The roll use case. */
  roll(userId: string, body: unknown): Promise<RollReply>;
  checks: CheckBonusSource;
};

/** What the table reads the dice of an effect were for. */
const ROLLED_FOR: Readonly<Record<string, string>> = { heal: 'Curación', apply_damage: 'Daño' };

const CHECK_MISSING =
  'a check or a saving throw is rolled with the bonus of the sheet: send in "check" what it is of and the server adds it';

const FIXED_IN_SECRET =
  'the group does not see it, and dice are rolled in sight: send the average of the dice as "amount"';

/** Whether a call is an effect that brings its dice, to be rolled before it lands. */
export const bringsDice = (call: ToolCall): boolean =>
  call.name in ROLLED_FOR && call.args.dice !== undefined;

/** The tools that roll before the table. `land` is what takes an effect once its dice are rolled. */
export function createRollTools(
  deps: RollToolDeps,
  { boardOf, onToken }: ToolTargets,
  keyOf: KeyOf,
  land: ToolRunner,
): { requestRoll: ToolRunner; rollEffect: ToolRunner } {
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
  const rollEffect = onToken(async (context, call, _board, token) => {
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
    return land(context, { ...call, args: { ...args, amount } });
  });

  return { requestRoll, rollEffect };
}
