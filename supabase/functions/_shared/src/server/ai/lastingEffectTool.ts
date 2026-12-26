// Generated from src/server/ai/lastingEffectTool.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import { type LastingStore, readLastingEffect } from '../combat/lastingEffects.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolResult } from './toolResult.ts';

export type KeepEffect = (call: ToolCall, caster: BoardToken) => Promise<ToolResult>;

const NOT_CONCENTRATING =
  'it keeps up no spell: cast it first with cast_spell, or put "concentrating" on a creature that is no character';

function reachOf({ args }: ToolCall): unknown {
  if (args.targetIds !== undefined) return { targetIds: args.targetIds };
  if (args.aroundFeet !== undefined) return { aroundFeet: args.aroundFeet };
  const aimed = 'aimX' in args || 'aimY' in args;
  return {
    area: {
      shape: args.areaShape,
      x: args.areaX,
      y: args.areaY,
      feet: args.areaFeet,
      ...(aimed && { aim: { x: args.aimX, y: args.aimY } }),
    },
    beyondFeet: args.beyondFeet ?? 0,
  };
}

/** Writes down what a spell that a creature keeps up does turn after turn, which the combat does by itself from then on. */
export const createKeepEffect =
  (effects: Pick<LastingStore, 'keep'>): KeepEffect =>
  async (call, caster) => {
    const { args } = call;
    const effect = readLastingEffect({
      name: args.name,
      when: args.when,
      save: args.dc === undefined ? null : { abilityId: args.abilityId, dc: args.dc },
      damage:
        args.damage === undefined ? null : { dice: args.damage, damageTypeId: args.damageType },
      halfOnSuccess: args.halfOnSuccess ?? false,
      conditionId: args.conditionId ?? null,
      reach: reachOf(call),
      spares: args.spareIds ?? [],
    });
    if (effect === null) {
      return fail(
        call,
        'invalid_request',
        {},
        'give its damage with "damageType", or a condition, a save whole with "abilityId" and "dc", and a cone or a line with where it runs towards',
      );
    }
    return (await effects.keep({ casterId: caster.id, effect }))
      ? succeed(call, { kept: effect.name })
      : fail(call, 'not_concentrating', {}, NOT_CONCENTRATING);
  };
