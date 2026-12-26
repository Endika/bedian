import { areaCells, cellOfCode } from '../../domain/board/areaCells';
import { isShownToPlayers } from '../../domain/board/BoardToken';
import { distanceFeet } from '../../domain/board/distance';
import { canFight } from '../../domain/board/vitalStatus';
import type { Breath } from '../../domain/character/ClassFeatures';
import type { PlanReply } from './actContext';
import { areaLines } from './combatLog';
import { spentOn } from './economy';
import { type FeatureResult, type Own, sheetsOf, useOf } from './featureUse';
import type { CombatEvent } from './ports';
import { clearLine } from './reach';
import type { SaveContext } from './savePlan';
import { resolveSaves } from './saveResolution';

/**
 * The breath of a dragonborn, towards the creature it aims at and over whoever is on the way, friends too: it takes the
 * place of an attack of the action.
 */
export async function breatheOut(
  ctx: SaveContext,
  feature: Own,
  breath: Breath,
  targetId: string | undefined,
  said: CombatEvent[],
): Promise<PlanReply<FeatureResult>> {
  const { state, member, role } = ctx;
  const { map, tokens } = state.board;
  const { token } = member;
  const aimed = tokens.find(({ id }) => id === targetId);
  if (!aimed || (role === 'player' && !isShownToPlayers(aimed))) {
    return { ok: false, error: 'target_not_found' };
  }
  if (aimed.id === token.id || !canFight(aimed)) return { ok: false, error: 'invalid_target' };
  const { shape, feet, dc, dice, damageTypeId } = breath;
  const cells = areaCells({ shape, x: token.x, y: token.y, feet, aim: aimed }, map);
  const caught = tokens.filter(
    (one) =>
      one.id !== token.id &&
      cells.some((code) => distanceFeet(map, { ...cellOfCode(code), size: 1 }, one) === 0) &&
      clearLine(map, token, one),
  );
  if (!caught.includes(aimed)) {
    const near = distanceFeet(map, token, aimed) <= feet;
    const error = near && !clearLine(map, token, aimed) ? 'no_line_of_sight' : 'out_of_range';
    return { ok: false, error };
  }
  const drawn = await areaLines(
    ctx.actor,
    { shape, damageTypeId, cells, seen: ctx.seenNow() },
    token,
    ctx.nextId,
  );
  const targets = caught.filter((one) => one.copyOf === null && canFight(one));
  const resolved = await resolveSaves(ctx, await ctx.fighters.of(state.board, targets), {
    save: {
      name: 'Aliento',
      abilityId: 'dex',
      dc,
      damage: [{ dice, damageTypeId }],
      halfOnSuccess: true,
    },
    source: token,
    targets,
    dodging: (id) => state.combat.combatants.some((one) => one.tokenId === id && one.dodging),
  });
  if (!resolved.ok) return resolved;
  return {
    ok: true,
    plan: {
      tokens: resolved.tokens,
      sheets: [...resolved.sheets, ...sheetsOf(token.characterId as string, null, useOf(feature))],
      spent: [spentOn('action', token.id)],
      events: [...said, ...drawn, ...resolved.events],
      result: {},
    },
  };
}
