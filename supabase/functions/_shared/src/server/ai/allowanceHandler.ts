// Generated from src/server/ai/allowanceHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { type AiAllowance, percentSpent, spendWindows } from '../../domain/ai/allowance.ts';
import type { BudgetLimits } from './budget.ts';

export type SpentReader = {
  /** In micro-USD, of everybody when `userId` is null; null when it cannot be read. */
  between(userId: string | null, from: Date, to: Date): Promise<number | null>;
};

export type AllowanceReply = ({ ok: true } & AiAllowance) | { ok: false; error: 'unavailable' };

type Deps = {
  spent: SpentReader;
  budget: BudgetLimits;
  clock: { now(): Date };
  /** What is set aside for a turn before it is made. */
  turnMicrousd: number;
};

export function createAllowanceHandler({ spent, budget, clock, turnMicrousd }: Deps) {
  return async (userId: string): Promise<AllowanceReply> => {
    const { day, month } = spendWindows(clock.now());
    const [today, all] = await Promise.all([
      spent.between(userId, ...day),
      spent.between(null, ...month),
    ]);
    if (today === null || all === null) return { ok: false, error: 'unavailable' };
    return {
      ok: true,
      spentPercent: percentSpent(today, budget.dailyPerPersonMicrousd, turnMicrousd),
      renewsAt: day[1].toISOString(),
      monthSpent: all + turnMicrousd > budget.monthlyTotalMicrousd,
    };
  };
}
