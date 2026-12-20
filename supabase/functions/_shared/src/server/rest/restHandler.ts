// Generated from src/server/rest/restHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { idsFromKey } from '../combat/uuidFromKey.ts';
import type { EventActor } from '../gamelog/ports.ts';
import { type NeedsView, needsViewOf } from './needsPlan.ts';
import type { NeedsMode } from './ports.ts';
import { parseNeedsBody, parseSleepBody, parseSpendBody, parseViewBody } from './restBody.ts';
import { type DiceCount, diceOf, type Member, playedBy, spentLine } from './restPlan.ts';
import {
  type ApplyDeps,
  knownOf,
  type RestDeps,
  type RestError,
  readTable,
  refusalOf,
  type Table,
} from './restTable.ts';

/** What a person sees of the hit dice of a character they play, or of any when they run the table. */
export type ShortView = {
  characterId: string;
  hitPoints: { current: number; max: number };
  /** One for each size of die; `roll` is what spending one rolls, or null when it cannot be spent now. */
  dice: (DiceCount & { roll: string | null })[];
  /** Whether the character is in the short rest that is open, and so may spend them. */
  open: boolean;
  /** What it carries to eat and drink and what hunger and thirst hold of it, when the table counts them. */
  needs?: NeedsView;
};

export type ViewReply =
  | { ok: true; day: number; short?: ShortView }
  | { ok: false; error: RestError };

export type NeedsReply = { ok: true; mode: NeedsMode } | { ok: false; error: RestError };

export type SleepReply = { ok: true; on: boolean } | { ok: false; error: RestError };

export type SpendReply =
  | { ok: true; healed?: number; replayed?: true }
  | { ok: false; error: RestError };

/** What a person is told of the hit dice of one character, or nothing when they may not know them. */
function shortViewOf(
  { policy, members, needs }: Table,
  window: readonly string[],
  characterId: string,
  mayRead: (member: Member) => boolean,
): ShortView | undefined {
  const member = members.find((found) => found.characterId === characterId);
  if (!member || member.sleeper === null || !mayRead(member)) return undefined;
  const { sleeper } = member;
  return {
    characterId,
    hitPoints: { current: sleeper.hitPoints, max: sleeper.maxHitPoints },
    dice: diceOf(policy, sleeper).map((count) => ({
      ...count,
      roll: policy.hitDieRoll(sleeper, count.sides),
    })),
    open: window.includes(characterId),
    ...(needs?.mode === 'count'
      ? { needs: needsViewOf(needs.rules, member.sheet, needs.wear.get(characterId)) }
      : {}),
  };
}

/**
 * What the day of the table is, for anyone at it; and, when it asks about a character, the hit dice of it for the
 * person who plays it or runs the table.
 */
export function createViewHandler(
  deps: Pick<RestDeps, 'roles' | 'store' | 'restFor' | 'needsFor'>,
) {
  const { roles, store } = deps;
  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const role = await roles.roleOf(request.campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    const { campaignId, characterId } = request;
    const dayOnly = async (): Promise<ViewReply> => ({
      ok: true,
      day: await store.day(campaignId),
    });
    if (characterId === null) return dayOnly();
    const known = await knownOf(deps, campaignId);
    if (known === null) return dayOnly();
    const table = await readTable(store, campaignId, known);
    const short = shortViewOf(
      table,
      await store.window(campaignId),
      characterId,
      (member) => role === 'gm' || playedBy(member, userId),
    );
    return { ok: true, day: table.day, ...(short ? { short } : {}) };
  };
}

/**
 * Spends one hit die of a character of the short rest that is open, for the person who plays it or the game master.
 * The die is rolled by the server under a key of its own, so asking again with `requestKey` meets the same roll and
 * spends nothing more; and whoever spends at the same time as another, spends: the write adds to the sheet.
 */
export function createSpendHandler(deps: ApplyDeps) {
  const { roles, store, roller, sha256 } = deps;
  return async (
    userId: string,
    body: unknown,
    actor: EventActor = { kind: 'person', userId },
  ): Promise<SpendReply> => {
    const request = parseSpendBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, characterId, requestKey, sides } = request;
    const role = await roles.roleOf(campaignId, userId);
    if (role === null) return { ok: false, error: 'campaign_not_found' };
    const lineKey = await idsFromKey(sha256, requestKey)();
    if (await store.done(campaignId, lineKey)) return { ok: true, replayed: true };
    const known = await knownOf(deps, campaignId);
    if (!known) return { ok: false, error: 'unavailable' };
    const window = await store.window(campaignId);
    if (window.length === 0) return { ok: false, error: 'no_short_rest' };

    const table = await readTable(store, campaignId, known);
    const member = table.members.find((found) => found.characterId === characterId);
    if (!member || member.sleeper === null) return { ok: false, error: 'invalid_target' };
    if (role !== 'gm' && !playedBy(member, userId)) return { ok: false, error: 'forbidden' };
    if (!window.includes(characterId)) return { ok: false, error: 'invalid_target' };
    const { policy } = known;
    const { sleeper } = member;
    const spec = policy.hitDieRoll(sleeper, sides);
    if (spec === null) return { ok: false, error: 'cannot_spend' };

    const rolled = await roller({
      campaignId,
      rollerId: known.campaign.ownerId,
      requestKey: await idsFromKey(sha256, `${requestKey}:die`)(),
      spec,
      purpose: 'Dado de golpe',
      visibility: 'public',
    });
    if (!rolled.ok) return rolled;
    const after = policy.afterHitDie(sleeper, sides, rolled.roll.total);
    const line = spentLine(member, sides);
    const spent = await store.spend({
      campaignId,
      requestKey: lineKey,
      characterId,
      sides,
      limit: sleeper.hitDice[sides] ?? 0,
      heal: after.hitPoints - sleeper.hitPoints,
      maxHitPoints: sleeper.maxHitPoints,
      event: {
        actor,
        visibility: line.visibility,
        body: { what: 'spent', day: table.day, who: line.who },
      },
    });
    if (spent.spent) return { ok: true, healed: spent.healed };
    if (spent.reason === 'replayed') return { ok: true, replayed: true };
    return { ok: false, error: spent.reason === 'closed' ? 'no_short_rest' : 'cannot_spend' };
  };
}

/**
 * Makes a table count the food and the water of its days, which starts every counter at 0, or stop counting them,
 * which lets go of what hunger and thirst held back. Only the game master does, and only under rules that have them.
 */
export function createNeedsHandler(
  deps: Pick<RestDeps, 'roles' | 'store' | 'restFor' | 'needsFor'>,
) {
  return async (userId: string, body: unknown): Promise<NeedsReply> => {
    const request = parseNeedsBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(deps.roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const known = await knownOf(deps, request.campaignId);
    if (known === null || known.rules === null) return { ok: false, error: 'unavailable' };
    await deps.store.setNeeds(request.campaignId, request.mode);
    return { ok: true, mode: request.mode };
  };
}

/**
 * Makes a table ask a save for each night without a long rest, which starts every count of nights at 0, or stop
 * asking it. Only the game master does, and only under rules that have it.
 */
export function createSleepHandler(
  deps: Pick<RestDeps, 'roles' | 'store' | 'restFor' | 'needsFor'>,
) {
  return async (userId: string, body: unknown): Promise<SleepReply> => {
    const request = parseSleepBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(deps.roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const known = await knownOf(deps, request.campaignId);
    if (known === null || known.rules === null) return { ok: false, error: 'unavailable' };
    await deps.store.setSleepSaves(request.campaignId, request.on);
    return { ok: true, on: request.on };
  };
}
