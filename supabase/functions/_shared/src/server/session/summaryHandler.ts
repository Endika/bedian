// Generated from src/server/session/summaryHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { BudgetScope, TextModelPort } from '../ai/dossierPorts.ts';
import { createMeteredModel, type MeteredModelDeps } from '../ai/meteredModel.ts';
import type { CampaignRoles } from '../board/ports.ts';
import type {
  FinishedState,
  NothingToDo,
  SummaryClaim,
  SummaryError,
  SummaryLines,
  SummaryStore,
  SummaryTexts,
} from './ports.ts';
import { parseSummaryBody } from './summaryBody.ts';

/** About 0.05 USD a call, at most 14 calls: 0.84 USD booked per summary. */
export const SUMMARY_ESTIMATE_MICROUSD = 60_000;

/** Four at once, the longest session ends within 120 s, inside the lease. */
export const SUMMARY_CALL_TIMEOUT_MS = 30_000;
export const SUMMARY_MAX_OUTPUT_TOKENS = 1_200;

export type SummaryOutcome =
  ({ ok: true } & SummaryTexts) | { ok: false; error: SummaryError; scope?: BudgetScope };

export type SummaryStatus = FinishedState | 'failed' | Exclude<NothingToDo, 'missing'>;

export type SummaryReply =
  | { ok: true; status: SummaryStatus; reason?: SummaryError; scope?: BudgetScope }
  | { ok: false; error: 'invalid_request' | 'not_found' };

export type SummaryHandlerDeps<Line> = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  store: SummaryStore;
  lines: SummaryLines<Line>;
  /** After this the work counts as lost. */
  leaseSeconds: number;
  /** Without one every call would fail, so none is made. */
  modelConfigured: boolean;
  summarise(
    model: TextModelPort,
    input: { group: readonly Line[]; gm: readonly Line[] },
  ): Promise<SummaryOutcome>;
};

/** A summary a person wrote is never overwritten. */
export function createSummaryHandler<Line>(deps: SummaryHandlerDeps<Line>) {
  async function write(
    userId: string,
    campaignId: string,
    claim: SummaryClaim,
  ): Promise<SummaryOutcome> {
    if (!deps.modelConfigured) return { ok: false, error: 'not_configured' };
    try {
      const { fromSeq, toSeq } = claim;
      const [group, gm] = await Promise.all([
        deps.lines.load(campaignId, fromSeq, toSeq, 'group'),
        deps.lines.load(campaignId, fromSeq, toSeq, 'gm'),
      ]);
      const model = createMeteredModel(
        { ...deps, estimateMicrousd: SUMMARY_ESTIMATE_MICROUSD },
        { userId, campaignId },
      );
      return await deps.summarise(model, { group, gm });
    } catch {
      deps.log('summary_threw');
      return { ok: false, error: 'unavailable' };
    }
  }

  return async (userId: string, body: unknown): Promise<SummaryReply> => {
    const request = parseSummaryBody(body);
    if (!request) return { ok: false, error: 'invalid_request' };
    const { campaignId, number } = request;
    if ((await deps.roles.roleOf(campaignId, userId)) !== 'gm') {
      return { ok: false, error: 'not_found' };
    }
    const claimed = await deps.store.claim(campaignId, number, deps.leaseSeconds, request.retry);
    if (claimed.status === 'missing') return { ok: false, error: 'not_found' };
    if (claimed.status !== 'claimed') return { ok: true, status: claimed.status };
    const { claim } = claimed;
    const outcome = await write(userId, campaignId, claim);
    if (outcome.ok) {
      const { summary, summaryGm } = outcome;
      const state = await deps.store.finish(campaignId, number, claim.leaseId, {
        summary,
        summaryGm,
      });
      return { ok: true, status: state ?? 'by_hand' };
    }
    const held = await deps.store.fail(campaignId, number, claim.leaseId, outcome.error);
    if (!held) return { ok: true, status: 'by_hand' };
    return outcome.scope === undefined
      ? { ok: true, status: 'failed', reason: outcome.error }
      : { ok: true, status: 'failed', reason: outcome.error, scope: outcome.scope };
  };
}
