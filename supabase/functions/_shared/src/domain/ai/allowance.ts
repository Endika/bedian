// Generated from src/domain/ai/allowance.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
/** Sent as `action` to the `gm` function to know how much of the day is spent. */
export const ALLOWANCE_ACTION = 'allowance';

export type AiAllowance = {
  /** Of the day of this person, 0 to 100; 100 when not even one more turn fits. */
  spentPercent: number;
  /** ISO. */
  renewsAt: string;
  /** The month of everybody is spent, whatever the day of this person. */
  monthSpent: boolean;
};

const DAY_MS = 24 * 60 * 60 * 1000;

/** In UTC, as the spend is counted. */
export function spendWindows(now: Date): { day: [Date, Date]; month: [Date, Date] } {
  const [year, month, date] = [now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()];
  const day = Date.UTC(year, month, date);
  return {
    day: [new Date(day), new Date(day + DAY_MS)],
    month: [new Date(Date.UTC(year, month)), new Date(Date.UTC(year, month + 1))],
  };
}

/** Never 100 while a turn fits, nor 0 once anything is spent. */
export function percentSpent(spent: number, cap: number, turn: number): number {
  if (spent + turn > cap) return 100;
  return Math.min(99, Math.ceil((spent * 100) / cap));
}
