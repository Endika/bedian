// Generated from src/server/ai/meteredModel.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { costOf, type PriceTable } from '../../domain/ai/CostLedger.ts';
import type { BudgetLimits } from './budget.ts';
import type { TextModelPort } from './dossierPorts.ts';
import type { Clock, SpendReserver } from './ports.ts';

export type MeteredModelDeps = {
  model: TextModelPort;
  reserver: SpendReserver;
  clock: Clock;
  budget: BudgetLimits;
  /** Defaults to the committed price list. */
  prices?: PriceTable;
  /** Called with a short fixed code, never with text from a person or a model. */
  log(code: string): void;
  /** What one call is expected to cost, in micro-USD: it is booked before the call is made. */
  estimateMicrousd: number;
};

/**
 * The model under the spend caps of the game master. Each call books its estimate before it is made,
 * checking the caps and booking in one step, as a tool of the person who asked; a call that is
 * refused never reaches the model. Afterwards the booking is settled with what the call really cost.
 * A call that fails keeps its estimate, as the money may well have been spent.
 */
export function createMeteredModel(
  deps: MeteredModelDeps,
  who: { userId: string; campaignId: string },
): TextModelPort {
  return {
    async complete(request) {
      const reserved = await deps.reserver.reserve({
        userId: who.userId,
        campaignId: who.campaignId,
        estimateMicrousd: deps.estimateMicrousd,
        limits: deps.budget,
      });
      if (!reserved.ok) return reserved;
      const calledAt = deps.clock.now().getTime();
      const answer = await deps.model.complete(request);
      if (!answer.ok) return answer;
      const { model, ...tokens } = answer.usage;
      const cost = costOf(tokens, model, deps.prices);
      if (!cost.ok) {
        deps.log(`ledger_${cost.error}`);
        return answer;
      }
      const settled = await deps.reserver.settle(reserved.id, {
        userId: who.userId,
        campaignId: who.campaignId,
        role: 'tool',
        model,
        ...tokens,
        costMicrousd: cost.microusd,
        durationMs: deps.clock.now().getTime() - calledAt,
      });
      if (!settled.ok) deps.log(`ledger_${settled.error}`);
      return answer;
    },
  };
}
