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

/**
 * Each call reads about 13 000 tokens and writes under 500 (`PART_CHARS`), which costs about 0.05 USD
 * of Sonnet: it is booked at 0.06 before it is made. A session is at most two readers of six parts
 * and one call to join them, 14 calls, so one summary books at most 0.84 USD, and a typical one 0.1.
 */
export const SUMMARY_ESTIMATE_MICROUSD = 60_000;

/**
 * A call of a summary gives up at 30 s and writes at most 1 200 tokens (a summary is asked to be about 400).
 * With four at once, the 14 calls of the longest session end within 120 s: inside the lease and the 150 s
 * that an Edge Function may run.
 */
export const SUMMARY_CALL_TIMEOUT_MS = 30_000;
export const SUMMARY_MAX_OUTPUT_TOKENS = 1_200;

export type SummaryOutcome =
  | ({ ok: true } & SummaryTexts)
  | { ok: false; error: SummaryError; scope?: BudgetScope };

/** What was done, or why nothing was: the state the session is left in, or what stopped the work. */
export type SummaryStatus = FinishedState | 'failed' | Exclude<NothingToDo, 'missing'>;

export type SummaryReply =
  | { ok: true; status: SummaryStatus; reason?: SummaryError; scope?: BudgetScope }
  | { ok: false; error: 'invalid_request' | 'not_found' };

export type SummaryHandlerError = Extract<SummaryReply, { ok: false }>['error'];

export type SummaryHandlerDeps<Line> = Omit<MeteredModelDeps, 'estimateMicrousd'> & {
  roles: CampaignRoles;
  store: SummaryStore;
  lines: SummaryLines<Line>;
  /** How long the work belongs to whoever took it before it counts as lost. */
  leaseSeconds: number;
  /** Whether a model is wired: without one every call would fail the same way, so none is made. */
  modelConfigured: boolean;
  /** Writes both summaries with the model it is given; the application layer's `summariseSession`. */
  summarise(
    model: TextModelPort,
    input: { group: readonly Line[]; gm: readonly Line[] },
  ): Promise<SummaryOutcome>;
};

/**
 * The summaries of a closed session, written for the game master of the table, with their budget. The
 * database hands the work to one call at a time and never to a session a person wrote; the lines of each
 * reader are read apart and the two summaries are written apart. Whatever goes wrong, the session stays
 * closed and says `failed` with a short reason, to be asked again by whoever runs the table.
 */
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
