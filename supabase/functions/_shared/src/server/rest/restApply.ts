// Generated from src/server/rest/restApply.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { attackSpec } from '../combat/attackDice.ts';
import { idsFromKey } from '../combat/uuidFromKey.ts';
import { type Rolled, type Rolls, type Trip, travel as travelOf } from './journey.ts';
import { needsBody } from './needsPlan.ts';
import type { RestCampaign, RestEvent } from './ports.ts';
import { type ApplyBody, parseApplyBody } from './restBody.ts';
import { createCompanionSpender } from './restCompanions.ts';
import {
  blockers,
  namedLines,
  type Readable,
  recoveredBy,
  restedLines,
  restersOf,
  startsShort,
  takesPart,
  writesOf,
} from './restPlan.ts';
import {
  type ApplyDeps,
  counting,
  type RestError,
  readIdleTable,
  refusalOf,
  sleeping,
  type Table,
} from './restTable.ts';

export type ApplyReply =
  { ok: true; day: number; replayed?: true } | { ok: false; error: RestError };

/** When a board or a sheet moved meanwhile. */
const ATTEMPTS = 2;

/** Null: redo from the start. */
type Made =
  | { made: 'done'; day: number }
  | { made: 'replayed' }
  | { made: 'refused'; error: RestError }
  | null;

const refusedBy = (reason: 'replayed' | 'combat_running' | 'day_moved' | 'stale'): Made => {
  if (reason === 'replayed') return { made: 'replayed' };
  return reason === 'stale' ? null : { made: 'refused', error: reason };
};

const eventOf = (userId: string, body: RestEvent['body']): RestEvent => ({
  actor: { kind: 'person', userId },
  visibility: 'all',
  body,
});

/** `day` is the day the person saw, so nobody rests twice. */
export function createApplyHandler(deps: ApplyDeps) {
  const { roles, store, roller, sha256 } = deps;
  const spendForCompanions = createCompanionSpender(deps);

  /** Keyed by night and person, so they roll the same again. */
  const rollsOf = ({ requestKey, campaignId }: ApplyBody, campaign: RestCampaign): Rolls => {
    const rolled = async (
      member: Readable,
      key: string,
      spec: string,
      purpose: string,
    ): Promise<Rolled<number>> => {
      const done = await roller({
        campaignId,
        rollerId: campaign.ownerId,
        requestKey: await idsFromKey(sha256, `${requestKey}:${member.characterId}:${key}`)(),
        spec,
        purpose,
        visibility: 'public',
      });
      return done.ok ? { ok: true, total: done.roll.total } : done;
    };
    return {
      save: (member, modifier, night) =>
        rolled(
          member,
          `${night}:need`,
          attackSpec('normal', modifier),
          'Salvación contra el hambre',
        ),
      sleepless: (member, modifier, night) =>
        rolled(
          member,
          `${night}:sleep`,
          attackSpec('normal', modifier),
          'Salvación contra el cansancio de una noche sin dormir',
        ),
      rest: (member, spec, night) => rolled(member, `${night}`, spec, 'Descanso largo'),
    };
  };

  const endDay = async (
    request: ApplyBody,
    table: Table,
    chosen: readonly Readable[],
    trip: Trip,
    userId: string,
    lineKey: string,
  ): Promise<Made> => {
    if (blockers(chosen).length > 0) return { made: 'refused', error: 'someone_is_dying' };
    const needs = counting(table);
    const nights = await travelOf({
      policy: table.policy,
      needs,
      sleep: sleeping(table),
      members: chosen,
      surroundings: request.surroundings,
      trip,
      confirmDeaths: request.confirmDeaths,
      rolls: rollsOf(request, table.campaign),
    });
    if (!nights.ok) return { made: 'refused', error: nights.error };
    const { travel } = nights;
    if (travel.nights === 0) return { made: 'refused', error: 'would_die' };
    const journey = travel.nights > 1;
    // Whoever the first night got up sleeps the next.
    const recovered =
      trip.kind === 'long'
        ? chosen
            .filter(({ kind }) => kind === 'rests' || journey)
            .map(({ characterId }) => characterId)
        : [];
    const applied = await store.apply({
      campaignId: request.campaignId,
      requestKey: lineKey,
      day: table.day,
      ...writesOf(table.boards, travel.rested, travel.takes, {
        policy: table.policy,
        ids: recovered,
      }),
      recovered,
      event: eventOf(userId, {
        what: trip.kind,
        day: table.day,
        ...(journey ? { days: travel.nights } : {}),
        who: restedLines(travel.rested, journey),
        ...(needs === null ? {} : { needs: needsBody(travel.costs, request.surroundings) }),
      }),
    });
    return applied.applied ? { made: 'done', day: applied.day } : refusedBy(applied.reason);
  };

  /** Also a long rest that was interrupted. */
  const openShort = async (
    request: ApplyBody,
    table: Table,
    chosen: readonly Readable[],
    userId: string,
    lineKey: string,
  ): Promise<Made> => {
    const nothing = request.kind === 'short' && request.interrupted;
    const resting = nothing ? [] : chosen;
    const opened = await store.openShort({
      campaignId: request.campaignId,
      requestKey: lineKey,
      day: table.day,
      window: resting.map(({ characterId }) => characterId),
      recovers: recoveredBy(resting),
      event: eventOf(userId, {
        what: request.kind === 'short' ? 'short' : 'long',
        day: table.day,
        who: namedLines(chosen),
        ...(request.interrupted ? { interrupted: true as const } : {}),
      }),
    });
    return opened.applied ? { made: 'done', day: table.day } : refusedBy(opened.reason);
  };

  return async (userId: string, body: unknown): Promise<ApplyReply> => {
    const request = parseApplyBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const lineKey = await idsFromKey(sha256, request.requestKey)();
    const trip: Trip | null =
      request.kind === 'short' || request.interrupted
        ? null
        : { kind: request.kind, nights: request.days };

    // A rest that leaves the day open opens the hit dice window, except an interrupted short one.
    const opensWindow = request.kind === 'short' ? !request.interrupted : request.interrupted;
    const finish = async (reply: ApplyReply): Promise<ApplyReply> => {
      if (opensWindow) await spendForCompanions(request.campaignId, userId, lineKey);
      return reply;
    };

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      if (await store.done(request.campaignId, lineKey)) {
        return finish({ ok: true, day: await store.day(request.campaignId), replayed: true });
      }
      const read = await readIdleTable(deps, request.campaignId);
      if (!read.ok) return read;
      const { table } = read;
      if (table.day !== request.day) return { ok: false, error: 'day_moved' };
      const chosen = restersOf(
        table.members,
        request.characterIds,
        trip === null ? startsShort(table.policy) : takesPart,
      );
      if (chosen === null) return { ok: false, error: 'invalid_target' };
      if (chosen.length === 0) return { ok: false, error: 'nobody_to_rest' };

      const made = await (trip === null
        ? openShort(request, table, chosen, userId, lineKey)
        : endDay(request, table, chosen, trip, userId, lineKey));
      if (made?.made === 'done') return finish({ ok: true, day: made.day });
      if (made?.made === 'refused') return { ok: false, error: made.error };
      if (made?.made === 'replayed') {
        return finish({ ok: true, day: await store.day(request.campaignId), replayed: true });
      }
    }
    return { ok: false, error: 'conflict' };
  };
}
