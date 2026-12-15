import type { NewAiCall, SpendReserver } from '../../src/server/ai/ports';

export type Booking = {
  id: string;
  userId: string;
  campaignId: string | null;
  microusd: number;
  /** What the call was settled with; null while it is only an estimate. */
  settled: NewAiCall | null;
};

export type FakeSpendReserver = SpendReserver & {
  readonly bookings: readonly Booking[];
};

/**
 * Books against the same rule as the database: what the person and everybody had spent before, plus
 * what is booked here, plus the estimate, may be at most the cap.
 */
export function createFakeSpendReserver(
  options: {
    dailySpent?: number;
    monthlySpent?: number;
    reserveFails?: boolean;
    settleFails?: boolean;
  } = {},
): FakeSpendReserver {
  const bookings: Booking[] = [];
  const booked = (userId: string | null) =>
    bookings
      .filter((b) => userId === null || b.userId === userId)
      .reduce((sum, b) => sum + (b.settled?.costMicrousd ?? b.microusd), 0);
  return {
    bookings,
    async reserve({ userId, campaignId, estimateMicrousd, limits }) {
      if (options.reserveFails) return { ok: false, error: 'unavailable' };
      const day = (options.dailySpent ?? 0) + booked(userId) + estimateMicrousd;
      if (day > limits.dailyPerPersonMicrousd) {
        return { ok: false, error: 'out_of_budget', scope: 'daily' };
      }
      const month = (options.monthlySpent ?? 0) + booked(null) + estimateMicrousd;
      if (month > limits.monthlyTotalMicrousd) {
        return { ok: false, error: 'out_of_budget', scope: 'monthly' };
      }
      const id = `reservation-${bookings.length + 1}`;
      bookings.push({ id, userId, campaignId, microusd: estimateMicrousd, settled: null });
      return { ok: true, id };
    },
    async settle(id, call) {
      const booking = bookings.find((b) => b.id === id && b.userId === call.userId);
      if (options.settleFails || !booking || booking.settled) {
        return { ok: false, error: 'unavailable' };
      }
      booking.settled = call;
      return { ok: true };
    },
  };
}
