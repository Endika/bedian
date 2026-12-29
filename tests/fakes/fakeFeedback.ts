import type {
  FeedbackError,
  FeedbackGateway,
  FeedbackKind,
  Opinion,
} from '../../src/application/feedback/FeedbackGateway';

export type FakeFeedback = FeedbackGateway & {
  opinions: Opinion[];
  fail(error: FeedbackError | null): void;
};

export function createFakeFeedback({
  reader = false,
  opinions = [],
}: {
  reader?: boolean;
  opinions?: Opinion[];
} = {}): FakeFeedback {
  let failing: FeedbackError | null = null;
  const answer = <T>(value: () => T) =>
    failing ? ({ ok: false, error: failing } as const) : ({ ok: true, value: value() } as const);
  const all = opinions.map((opinion) => ({ ...opinion }));
  return {
    opinions: all,
    fail: (error) => {
      failing = error;
    },
    send: async (kind: FeedbackKind, message, moment) =>
      answer(() => {
        all.unshift({
          id: `op-${all.length + 1}`,
          kind,
          message,
          moment,
          createdAt: '2026-12-29T10:00:00Z',
          settled: false,
        });
        return null;
      }),
    isReader: async () => answer(() => reader),
    list: async () => answer(() => all.map((opinion) => ({ ...opinion }))),
    settle: async (id, settled) =>
      answer(() => {
        for (const opinion of all) if (opinion.id === id) opinion.settled = settled;
        return null;
      }),
    remove: async (id) =>
      answer(() => {
        all.splice(
          all.findIndex((opinion) => opinion.id === id),
          1,
        );
        return null;
      }),
    exportMine: async () => answer(() => all),
  };
}
