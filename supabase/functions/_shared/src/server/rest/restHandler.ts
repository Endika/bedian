// Generated from src/server/rest/restHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Sha256 } from '../../domain/dice/commitment.ts';
import type { LongRestKind, RestPolicy } from '../../domain/mechanics/RestPolicy.ts';
import type { CampaignRoles } from '../board/ports.ts';
import type { CombatRoller, CombatRollFailure } from '../combat/combatRoller.ts';
import { idsFromKey } from '../combat/uuidFromKey.ts';
import type { RestBoard, RestCampaign, RestStore } from './ports.ts';
import {
  type ApplyBody,
  type PreviewBody,
  parseApplyBody,
  parsePreviewBody,
  parseViewBody,
} from './restBody.ts';
import {
  blockers,
  charactersOn,
  type Member,
  membersOf,
  type Readable,
  type Rested,
  restedLines,
  restersOf,
  writesOf,
} from './restPlan.ts';

export type RestError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'forbidden'
  | 'unavailable'
  | 'combat_running'
  | 'invalid_target'
  | 'nobody_to_rest'
  | 'someone_is_dying'
  | 'day_moved'
  | CombatRollFailure;

export type RestDeps = {
  roles: CampaignRoles;
  store: RestStore;
  /** How a rule profile lets a creature rest, or null for a profile this server does not know. */
  restFor(profileId: string): RestPolicy | null;
};

export type ApplyDeps = RestDeps & {
  roller: CombatRoller;
  sha256: Sha256;
};

export type ViewReply = { ok: true; day: number } | { ok: false; error: RestError };

/** What changes for one of the characters of the table, as the game master is told it before confirming. */
export type PreviewMember = {
  characterId: string;
  name: string;
  /** `unreadable` is a sheet the table cannot read: nothing can be done for it. */
  kind: LongRestKind | 'unreadable';
  /** Whether the rest is for them: those that can take part are, unless the request names others. */
  chosen: boolean;
  /** Null for a sheet that cannot be read. */
  hitPoints: { from: number; to: number; max: number } | null;
  temporaryHitPoints: { from: number; to: number } | null;
  exhaustion: { from: number; to: number } | null;
  /** The dice that are rolled for them when the rest is made, or null when none are. */
  dice: string | null;
};

export type PreviewReply =
  | { ok: true; day: number; members: PreviewMember[] }
  | { ok: false; error: RestError };

export type ApplyReply =
  | { ok: true; day: number; replayed?: true }
  | { ok: false; error: RestError };

type Table = {
  campaign: RestCampaign;
  policy: RestPolicy;
  day: number;
  boards: readonly RestBoard[];
  members: Member[];
};

/** Why the person may not run the table, or null when they do: a person who is not at it does not know it is there. */
async function refusalOf(
  roles: CampaignRoles,
  campaignId: string,
  userId: string,
): Promise<'campaign_not_found' | 'forbidden' | null> {
  const role = await roles.roleOf(campaignId, userId);
  if (role === null) return 'campaign_not_found';
  return role === 'gm' ? null : 'forbidden';
}

/** The table as it is now: the day, the boards and who is at it. A combat on says so before anything else. */
async function readTable(
  { store, restFor }: Pick<RestDeps, 'store' | 'restFor'>,
  campaignId: string,
): Promise<{ ok: true; table: Table } | { ok: false; error: 'unavailable' | 'combat_running' }> {
  const campaign = await store.campaignOf(campaignId);
  const policy = campaign && restFor(campaign.profileId);
  if (!campaign || !policy) return { ok: false, error: 'unavailable' };
  if (await store.combatRunning(campaignId)) return { ok: false, error: 'combat_running' };
  const day = await store.day(campaignId);
  const boards = await store.boards(campaignId);
  const characterIds = charactersOn(boards);
  const sheets = await store.sheets(campaign.profileId, characterIds);
  const spent = await store.spent(characterIds);
  return {
    ok: true,
    table: { campaign, policy, day, boards, members: membersOf(policy, boards, sheets, spent) },
  };
}

/** What the day of the table is, for anyone at it. */
export function createViewHandler({ roles, store }: Pick<RestDeps, 'roles' | 'store'>) {
  return async (userId: string, body: unknown): Promise<ViewReply> => {
    const request = parseViewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    if ((await roles.roleOf(request.campaignId, userId)) === null) {
      return { ok: false, error: 'campaign_not_found' };
    }
    return { ok: true, day: await store.day(request.campaignId) };
  };
}

function previewOf(policy: RestPolicy, chosen: readonly Member[]) {
  return (member: Member): PreviewMember => {
    const base = { characterId: member.characterId, name: member.name, kind: member.kind };
    const picked = chosen.includes(member);
    if (member.sleeper === null) {
      return {
        ...base,
        chosen: picked,
        hitPoints: null,
        temporaryHitPoints: null,
        exhaustion: null,
        dice: null,
      };
    }
    const before = member.sleeper;
    const after = policy.afterLongRest(before, null);
    return {
      ...base,
      chosen: picked,
      hitPoints: { from: before.hitPoints, to: after.hitPoints, max: before.maxHitPoints },
      temporaryHitPoints: { from: before.temporaryHitPoints, to: after.temporaryHitPoints },
      exhaustion: { from: before.exhaustion, to: after.exhaustion },
      dice: policy.longRestRoll(before),
    };
  };
}

/**
 * What a long rest would do for each character of the table, for the game master who is about to end the day. It
 * is the plan the rest makes, with nothing rolled and nothing written.
 */
export function createPreviewHandler(deps: RestDeps) {
  return async (userId: string, body: unknown): Promise<PreviewReply> => {
    const request: PreviewBody | null = parsePreviewBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(deps.roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const read = await readTable(deps, request.campaignId);
    if (!read.ok) return read;
    const { table } = read;
    const chosen = restersOf(table.members, request.characterIds);
    if (chosen === null) return { ok: false, error: 'invalid_target' };
    return {
      ok: true,
      day: table.day,
      members: table.members.map(previewOf(table.policy, chosen)),
    };
  };
}

/** The attempts a rest is made again from the start because a board or a sheet moved while it was worked out. */
const ATTEMPTS = 2;

/**
 * Ends the day of a table with a long rest, for the game master, who says so in the record. It is made against
 * the table as it is and written once: all or nothing. `requestKey` names the rest, so asking again with it
 * changes nothing; and if something moved meanwhile it is made again from the start with the same keys, so the
 * same dice. `day` is the day the person saw: if the table is on another one, nobody rests twice.
 */
export function createApplyHandler(deps: ApplyDeps) {
  const { roles, store, roller, sha256 } = deps;

  /** The member after the rest, with the dice the policy asks for rolled under a key of their own. */
  const rest = async (
    { campaignId, requestKey }: ApplyBody,
    { campaign, policy }: Table,
    member: Readable,
  ): Promise<{ ok: true; rested: Rested } | { ok: false; error: CombatRollFailure }> => {
    const spec = policy.longRestRoll(member.sleeper);
    if (spec === null) {
      return { ok: true, rested: { member, after: policy.afterLongRest(member.sleeper, null) } };
    }
    const rolled = await roller({
      campaignId,
      rollerId: campaign.ownerId,
      requestKey: await idsFromKey(sha256, `${requestKey}:${member.characterId}`)(),
      spec,
      purpose: 'Descanso largo',
      visibility: 'public',
    });
    if (!rolled.ok) return rolled;
    return {
      ok: true,
      rested: { member, after: policy.afterLongRest(member.sleeper, rolled.roll.total) },
    };
  };

  return async (userId: string, body: unknown): Promise<ApplyReply> => {
    const request = parseApplyBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const refusal = await refusalOf(roles, request.campaignId, userId);
    if (refusal) return { ok: false, error: refusal };
    const lineKey = await idsFromKey(sha256, request.requestKey)();

    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      if (await store.done(request.campaignId, lineKey)) {
        return { ok: true, day: await store.day(request.campaignId), replayed: true };
      }
      const read = await readTable(deps, request.campaignId);
      if (!read.ok) return read;
      const { table } = read;
      if (table.day !== request.day) return { ok: false, error: 'day_moved' };
      const chosen = restersOf(table.members, request.characterIds);
      if (chosen === null) return { ok: false, error: 'invalid_target' };
      if (chosen.length === 0) return { ok: false, error: 'nobody_to_rest' };
      if (blockers(chosen).length > 0) return { ok: false, error: 'someone_is_dying' };

      const rested: Rested[] = [];
      for (const member of chosen) {
        const done = await rest(request, table, member);
        if (!done.ok) return done;
        rested.push(done.rested);
      }
      const applied = await store.apply({
        campaignId: request.campaignId,
        requestKey: lineKey,
        day: table.day,
        ...writesOf(table.boards, rested),
        event: {
          actor: { kind: 'person', userId },
          body: { what: 'long', day: table.day, who: restedLines(rested) },
        },
      });
      if (applied.applied) return { ok: true, day: applied.day };
      if (applied.reason === 'replayed') {
        return { ok: true, day: await store.day(request.campaignId), replayed: true };
      }
      if (applied.reason !== 'stale') return { ok: false, error: applied.reason };
    }
    return { ok: false, error: 'conflict' };
  };
}
