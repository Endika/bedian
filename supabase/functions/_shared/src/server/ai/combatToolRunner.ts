// Generated from src/server/ai/combatToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ActReply } from '../combat/actHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import type { EffectReply } from '../combat/effectHandler.ts';
import type { EffectRequest } from '../combat/effectPlan.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

type Args = ToolCall['args'];
type Fields = Record<string, string | number | boolean | null | undefined>;

/** The fields that are there: a reply leaves out what it has nothing to say about. */
const present = (fields: Fields): ResultData =>
  Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  ) as ResultData;

const given = (args: Args, ...names: string[]): Record<string, unknown> =>
  Object.fromEntries(names.filter((name) => name in args).map((name) => [name, args[name]]));

function attackAct(args: Args): unknown {
  const source =
    args.entry !== undefined
      ? { entry: args.entry }
      : args.weaponId !== undefined
        ? { weaponId: args.weaponId }
        : {
            custom: {
              bonus: args.bonus,
              damage: args.damage,
              damageTypeId: args.damageType,
              range: args.range,
            },
          };
  return { kind: 'attack', targetId: args.targetId, source, ...given(args, 'economy') };
}

/** What the model is told when the use case recognised the call: the key of a call is its step and its place, so the first thing done there is the one that stands. */
export const REPLAYED_NOTE =
  'this already happened in an earlier try: read the record, do not repeat it or tell something else';

const SAVE_EXTRAS = ['abilityId', 'dc', 'damage', 'damageType', 'halfOnSuccess', 'conditionId'];

const AREA_ARGS = ['areaShape', 'areaX', 'areaY', 'areaFeet', 'aimX', 'aimY'];

/** The area the arguments describe, left for the act to check; none when they do not mention one. */
function areaOf(args: Args): { area: unknown } | Record<string, never> {
  if (!AREA_ARGS.some((name) => name in args)) return {};
  const aimed = 'aimX' in args || 'aimY' in args;
  return {
    area: {
      shape: args.areaShape,
      x: args.areaX,
      y: args.areaY,
      feet: args.areaFeet,
      ...(aimed ? { aim: { x: args.aimX, y: args.aimY } } : {}),
    },
  };
}

function saveAct(args: Args): unknown {
  const source =
    args.entry !== undefined
      ? { entry: args.entry }
      : {
          custom: {
            abilityId: args.abilityId,
            dc: args.dc,
            ...given(args, 'damage', 'halfOnSuccess', 'conditionId'),
            ...(args.damageType === undefined ? {} : { damageTypeId: args.damageType }),
          },
        };
  return {
    kind: 'save',
    targetIds: args.targetIds,
    source,
    ...areaOf(args),
    ...given(args, 'economy'),
  };
}

const actionAct = (args: Args): unknown => ({
  kind: 'action',
  action: args.action,
  ...given(args, 'economy', 'targetId', 'amount'),
});

const WHY_REFUSED: Partial<Record<string, string>> = {
  invalid_request:
    'the target, the attack, its dice or its condition do not make a valid act: a condition is sent by the id the rules list',
  nothing_left:
    'the action, bonus action or reaction it takes is spent already in this turn: this says nothing of the spell slots',
  out_of_range:
    'the target is further than this attack reaches: use one with enough range, or send together move_token next to it and the attack again',
  no_line_of_sight:
    'a wall or a closed door is between them: send together move_token next to the target and the attack again, or strike at somebody it sees',
  unknown_condition:
    'send the id of the condition, in English and lowercase, such as "prone". Who drops to 0 hit points is unconscious already: put nothing on it',
};

const CRITICAL_NOTE =
  'a critical hit: if its player asked for something more on this hit, such as a Divine Smite, cast it now, with twice its dice';

/** What hurt and felled nobody says so out loud, for a model tells a great blow as a fall. */
const standing = (harm: { damage?: unknown; fell?: unknown } | undefined) =>
  typeof harm?.damage === 'number' && harm.fell === undefined ? { targetFell: false } : {};

function actResult(call: ToolCall, reply: ActReply): ToolResult {
  if (!reply.ok) {
    return fail(call, reply.error, {}, WHY_REFUSED[reply.error]);
  }
  const { ok: _ok, attack, saves, ...turn } = reply;
  const critical = attack?.outcome === 'crit' && attack.fell === undefined;
  return succeed(
    call,
    present({
      ...turn,
      ...attack,
      ...standing(attack),
      saves: JSON.stringify(saves?.map((save) => ({ ...save, ...standing(save) }))),
      note: turn.replayed ? REPLAYED_NOTE : critical ? CRITICAL_NOTE : undefined,
    }),
  );
}

function effectResult(call: ToolCall, reply: EffectReply): ToolResult {
  if (!reply.ok) return fail(call, reply.error, {}, WHY_REFUSED[reply.error]);
  return succeed(
    call,
    present({
      ...reply.result,
      ...standing(reply.result),
      replayed: reply.replayed,
      note: reply.replayed ? REPLAYED_NOTE : undefined,
    }),
  );
}

const effectOf = (call: ToolCall): EffectRequest | null => {
  const { args } = call;
  const tokenId = args.tokenId as string;
  switch (call.name) {
    case 'apply_damage':
      return {
        kind: 'damage',
        tokenId,
        amount: args.amount as number,
        damageTypeId: (args.damageType as string | undefined) ?? null,
      };
    case 'heal':
      return { kind: 'heal', tokenId, amount: args.amount as number };
    case 'set_condition':
      return {
        kind: 'condition',
        tokenId,
        conditionId: args.conditionId as string,
        on: args.on as boolean,
      };
    case 'stabilize':
      return { kind: 'stabilize', tokenId };
    case 'creature_roll':
      return {
        kind: 'check',
        tokenId,
        dice: args.dice as string,
        reason: args.reason as string,
        secret: args.visibility === 'gm',
      };
    default:
      return null;
  }
};

/**
 * The tools of the game master that fight and hurt, which go through the use cases of the combat as the AI and
 * never around them: the same rules, the same checks and the same lines of the record, written as the AI. Answers
 * `null` for a call that is not one of them. A call keeps its `callKey`, so a step that is tried again does not
 * make it twice.
 */
export function createCombatTools(combat: AiCombat, newKey: () => string) {
  return async (context: ToolContext, call: ToolCall): Promise<ToolResult | null> => {
    const { args } = call;
    const { campaignId } = context;
    const key = context.callKey ?? newKey();
    switch (call.name) {
      case 'attack':
        return actResult(
          call,
          await combat.act(campaignId, key, args.tokenId as string, attackAct(args)),
        );
      case 'force_save':
        if (args.entry !== undefined && SAVE_EXTRAS.some((name) => name in args)) {
          return fail(
            call,
            'entry_takes_no_extras',
            {},
            'send "entry" alone, or the effect made up with "abilityId" and "dc"',
          );
        }
        return actResult(
          call,
          await combat.act(campaignId, key, args.tokenId as string, saveAct(args)),
        );
      case 'take_action':
        return actResult(
          call,
          await combat.act(campaignId, key, args.tokenId as string, actionAct(args)),
        );
      case 'start_combat': {
        const reply = await combat.start(campaignId, key, {
          tokenIds: args.tokenIds as string[],
          ...(args.surprised === undefined ? {} : { surprised: args.surprised as string[] }),
        });
        return reply.ok
          ? succeed(
              call,
              present({
                combatId: reply.combatId,
                joined: reply.joined,
                alsoIn: reply.alsoIn?.join(', '),
                fallen: reply.fallen?.join(', '),
              }),
            )
          : fail(call, reply.error);
      }
      case 'end_combat': {
        const reply = await combat.end(campaignId);
        return reply.ok ? succeed(call, { ended: reply.ended }) : fail(call, reply.error);
      }
      default: {
        const request = effectOf(call);
        return request === null
          ? null
          : effectResult(call, await combat.effect(campaignId, key, request));
      }
    }
  };
}
