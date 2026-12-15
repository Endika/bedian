export type BudgetLimits = {
  dailyPerPersonMicrousd: number;
  monthlyTotalMicrousd: number;
};

/** Proposed figures, 2 USD a day per person and 10 USD a month overall; still to be confirmed. */
export const DEFAULT_LIMITS: BudgetLimits = {
  dailyPerPersonMicrousd: 2_000_000,
  monthlyTotalMicrousd: 10_000_000,
};
