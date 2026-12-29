export type BudgetLimits = {
  dailyPerPersonMicrousd: number;
  monthlyTotalMicrousd: number;
};

/** 4 USD a day per person and 10 USD a month overall. */
export const DEFAULT_LIMITS: BudgetLimits = {
  dailyPerPersonMicrousd: 4_000_000,
  monthlyTotalMicrousd: 10_000_000,
};
