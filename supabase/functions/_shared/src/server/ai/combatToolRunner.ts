// Generated from src/server/ai/combatToolRunner.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { HealingFeatureId } from '../../domain/character/ClassFeatures.ts';
import type { ActReply } from '../combat/actHandler.ts';
import type { AiCombat } from '../combat/aiCombat.ts';
import type { EffectReply } from '../combat/effectHandler.ts';
import type { EffectRequest } from '../combat/effectPlan.ts';
import type { ToolCall } from './gmPorts.ts';
import { trapData } from './moveTool.ts';
import { fail, type ResultData, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

type Args = ToolCall['args'];
type Fields = Record<string, string | number | boolean | null | undefined>;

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

/** A call's key is its step and place, so what was done there first stands. */
export const REPLAYED_NOTE =
  'this already happened in an earlier try: read the record, do not repeat it or tell something else';

const SAVE_EXTRAS = ['abilityId', 'dc', 'damage', 'damageType', 'halfOnSuccess', 'conditionId'];

const AREA_ARGS = ['areaShape', 'areaX', 'areaY', 'areaFeet', 'aimX', 'aimY'];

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

export const castAct = (args: Args): unknown => ({
  kind: 'cast',
  spellId: args.spellId,
  ...(args.level === undefined ? {} : { slotLevel: args.level }),
  ...given(args, 'targetIds', 'metamagic', 'sparesFriends'),
  ...(args.damageType === undefined ? {} : { damageTypeId: args.damageType }),
  ...('x' in args || 'y' in args ? { point: { x: args.x, y: args.y } } : {}),
});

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
    'the target is further than this attack reaches: use one with enough range, or send together move_token next to it and the attack again. The character of a player moves only if its player said so: if not, ask them',
  no_line_of_sight:
    'a wall or a closed door is between them, and it shelters from an area too: send together move_token next to the target and the attack again, or strike at somebody it sees. The character of a player moves only if its player said so: if not, ask them',
  nobody_there:
    'nobody who can be hurt is where the area falls: aim it at another cell or creature',
  friends_there:
    'they asked to hurt nobody of the group, and wherever it falls from there the area catches one of them, so nothing was cast or spent. If they also asked to step aside first, send move_token to the first of "cellsThatServe" ("x,y", the best first) and cast it again; if none is listed, no place near it serves, so move nobody and tell that. If not, cast nothing: tell who would be caught and ask whether they cast it all the same, step aside to where it runs clear or do something else, and never name a cell to them',
  no_room: 'every cell around there is taken: aim it at another cell',
  at_full_health: 'whom it heals lacks no hit points: narrate that there is no need',
  spell_not_ready:
    'that is not among the spells its sheet lists as ready: narrate that the character cannot cast it and ask what they do instead, and cast no other spell for them',
  no_slots_left:
    'no slot that serves is left until a rest: narrate that and ask what they do instead, and cast no other spell for them',
  too_big:
    'whoever is more than one size bigger cannot be grappled nor shoved: narrate that and ask what they do instead',
  already_active:
    'it is on already: whoever is held or on the ground cannot be so twice, a rage goes on by itself, and a mark or a curse passes to another creature only once the one that has it falls',
  no_uses_left:
    'nothing is left of that feature until a rest: narrate that, and heal nobody with it',
  not_poisoned: 'whom it touches is not poisoned: narrate that there is no need',
  combat_running:
    'a combat is on, where it takes a turn: send take_action in the turn of whoever has it',
  no_metamagic:
    'its sheet does not list that metamagic, not enough points are left for it or it changes nothing of this spell: cast it without',
  one_slot_a_turn:
    'it has spent a spell slot in this turn already, and a turn allows one: a cantrip or something else may still be done',
  armor_blocks: 'the character cannot cast in armor it is not trained with: narrate that',
  unknown_condition:
    'send the id of the condition, in English and lowercase, such as "prone". Who drops to 0 hit points is unconscious already: put nothing on it',
};

const CRITICAL_NOTE =
  'a critical hit: if its player asked for something more on this hit, such as a Divine Smite, cast it now with cast_spell. If the spell is not whole, its dice are doubled by you';

const CAST_NOTE =
  'the slot, the action and the hit points are written already: narrate it, and send no other call for them';
const STILL_UP =
  '. Who has "targetFell" false is still up and fighting: tell no fall, no death and no end of the fight for them';
const HOW_TO_AIM =
  'aim it with "targetIds" at no more creatures than the spell reaches, or an area at one creature or at the cell of "x" and "y", never both; and give a "damageType" only to a spell that lets its caster choose, one of those it lists';

type Cast = Extract<ActReply, { ok: true }>['cast'];

/** Harm that felled nobody says so, for a model tells a great blow as a fall. */
const standing = (harm: { damage?: unknown; fell?: unknown } | undefined) =>
  typeof harm?.damage === 'number' && harm.fell === undefined ? { targetFell: false } : {};

const eachStanding = <Harm extends { damage?: unknown; fell?: unknown }>(
  harms: readonly Harm[] | undefined,
) => harms?.map((harm) => ({ ...harm, ...standing(harm) }));

// Stryker disable next-line ArrayDeclaration: equivalent, what is no harm hurts nobody
const castNote = ({ attacks = [], saves = [] }: NonNullable<Cast>): string =>
  [...attacks, ...saves].some((harm) => 'targetFell' in standing(harm))
    ? `${CAST_NOTE}${STILL_UP}`
    : CAST_NOTE;

/** What a whole spell came to, in a combat or out of it. */
export function castResult(call: ToolCall, reply: ActReply | EffectReply): ToolResult {
  const result =
    !reply.ok || 'round' in reply ? actResult(call, reply as ActReply) : effectResult(call, reply);
  return !result.ok && result.code === 'invalid_request'
    ? { ...result, detail: HOW_TO_AIM }
    : result;
}

const DOWN_THE_CHASM =
  'it went over the edge and down the chasm: its damage is rolled and written already, and it lies prone down there, unless it took none. Tell the fall, and send no roll, apply_damage or set_condition for it. Without "fell" it is still up to fight and may climb out by walking';

const WITH_HANDS = new Set<unknown>(['grapple', 'knock-down', 'push']);
const NO_HANDS =
  'only a character does that with its bare hands: a creature uses an action of its stat block, or force_save with "abilityId", "dc" and "conditionId"';

function actResult(
  call: ToolCall,
  reply: ActReply,
  why: Partial<Record<string, string>> = {},
): ToolResult {
  if (!reply.ok) {
    const cellsThatServe = reply.from?.map(({ x, y }) => `${x},${y}`).join(' or ');
    return fail(
      call,
      reply.error,
      present({ cellsThatServe }),
      {
        ...WHY_REFUSED,
        ...why,
      }[reply.error],
    );
  }
  const { ok: _ok, attack, saves, sheltered, cast, trap, fall, ...turn } = reply;
  const critical = attack?.outcome === 'crit' && attack.fell === undefined;
  return succeed(
    call,
    present({
      ...turn,
      ...attack,
      ...standing(attack),
      ...trapData(trap),
      ...(fall && {
        fellFeet: fall.feet,
        ...present({ damage: fall.damage, fell: fall.fell }),
        ...standing(fall),
        fallNote: DOWN_THE_CHASM,
      }),
      saves: JSON.stringify(eachStanding(saves)),
      ...(sheltered && { shelteredByAWall: JSON.stringify(sheltered) }),
      cast: JSON.stringify(
        cast && { ...cast, attacks: eachStanding(cast.attacks), saves: eachStanding(cast.saves) },
      ),
      note: turn.replayed ? REPLAYED_NOTE : critical ? CRITICAL_NOTE : cast && castNote(cast),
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
      note: reply.replayed ? REPLAYED_NOTE : reply.result.cast ? CAST_NOTE : undefined,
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
    case 'heal_with_feature':
      return {
        kind: 'feature',
        tokenId,
        featureId: args.action as HealingFeatureId,
        ...given(args, 'targetId', 'amount'),
      };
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

/** Null for other tools. Goes through the use cases, so the combat rules hold. */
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
          WITH_HANDS.has(args.action) ? { unknown_attack: NO_HANDS } : {},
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
