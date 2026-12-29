// Generated from src/server/ai/budget.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type BudgetLimits = {
  dailyPerPersonMicrousd: number;
  monthlyTotalMicrousd: number;
};

/** 2 USD a day per person and 10 USD a month overall. */
export const DEFAULT_LIMITS: BudgetLimits = {
  dailyPerPersonMicrousd: 2_000_000,
  monthlyTotalMicrousd: 10_000_000,
};
