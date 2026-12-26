import { costOf, type PriceTable } from '../../domain/ai/CostLedger';
import type { BudgetLimits } from './budget';
import type { TextModelPort } from './dossierPorts';
import type { Clock, SpendReserver } from './ports';

export type MeteredModelDeps = {
  model: TextModelPort;
  reserver: SpendReserver;
  clock: Clock;
  budget: BudgetLimits;
  prices?: PriceTable;
  /** Short fixed code, never text from a person or a model. */
  log(code: string): void;
  /** Booked before the call is made. */
  estimateMicrousd: number;
};

/** Refused calls never reach the model; a failed one keeps its estimate, maybe spent. */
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
