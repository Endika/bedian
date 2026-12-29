import type { CombatBrief } from '../../src/domain/combat/CombatBrief';
import type { CombatLens, CombatReader } from '../../src/server/combat/sceneReader';

/** A reader that tells the same combat to whoever asks, and remembers who asked for what. */
export function createFakeCombatReader(brief: CombatBrief | null = null): CombatReader & {
  asked: [string, CombatLens][];
} {
  const asked: [string, CombatLens][] = [];
  return {
    asked,
    healing: async () => new Map(),
    read: async (campaignId, lens) => {
      asked.push([campaignId, lens]);
      return brief;
    },
  };
}
