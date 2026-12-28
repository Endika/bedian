// Generated from src/server/combat/breath.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { areaCells, cellOfCode } from '../../domain/board/areaCells.ts';
import { isShownToPlayers } from '../../domain/board/BoardToken.ts';
import { distanceFeet, nearestCell } from '../../domain/board/distance.ts';
import { canFight } from '../../domain/board/vitalStatus.ts';
import type { Breath } from '../../domain/character/ClassFeatures.ts';
import type { PlanReply } from './actContext.ts';
import { areaLines } from './combatLog.ts';
import { spentOn } from './economy.ts';
import { type FeatureResult, type Own, sheetsOf, useOf } from './featureUse.ts';
import type { CombatEvent } from './ports.ts';
import { clearLine, unsheltered } from './reach.ts';
import type { SaveContext } from './savePlan.ts';
import { resolveSaves } from './saveResolution.ts';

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
  const aim = nearestCell(token, aimed);
  const cells = areaCells({ shape, x: token.x, y: token.y, feet, aim }, map);
  const inReach = tokens.filter(
    (one) =>
      one.id !== token.id &&
      cells.some((code) => distanceFeet(map, { ...cellOfCode(code), size: 1 }, one) === 0),
  );
  if (!inReach.includes(aimed)) return { ok: false, error: 'out_of_range' };
  const caught = inReach.filter((one) => clearLine(map, token, one));
  if (!caught.includes(aimed)) return { ok: false, error: 'no_line_of_sight' };
  const drawn = await areaLines(
    ctx.actor,
    { shape, damageTypeId, cells: unsheltered(map, token, cells), seen: ctx.seenNow() },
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
