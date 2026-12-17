import type { RollEvents, RollRow } from '../../src/server/dice/ports';

/** Roll events that go nowhere, for tests that are not about the record. */
export const noRollEvents: RollEvents = {
  rolled: async () => {},
  revealed: async () => {},
};

export type RecordingRollEvents = RollEvents & {
  rolls: RollRow[];
  reveals: { roll: RollRow; userId: string }[];
};

export function recordingRollEvents(): RecordingRollEvents {
  const fake: RecordingRollEvents = {
    rolls: [],
    reveals: [],
    async rolled(roll) {
      fake.rolls.push(roll);
    },
    async revealed(roll, userId) {
      fake.reveals.push({ roll, userId });
    },
  };
  return fake;
}
