import { uuidFromKey } from '../combat/uuidFromKey';
import { createSpendHandler } from './restHandler';
import { dieToSpend, spentCount } from './restPlan';
import { type ApplyDeps, knownOf, readTable } from './restTable';

/** Die keys count the dice already spent, so a rerun goes on with the next. */
export function createCompanionSpender(deps: ApplyDeps) {
  const { store, sha256 } = deps;
  const spend = createSpendHandler(deps);
  return async (campaignId: string, userId: string, lineKey: string): Promise<void> => {
    const players = await store.companions(campaignId);
    const known = players.length === 0 ? null : await knownOf(deps, campaignId);
    if (!known) return;
    const { members } = await readTable(store, campaignId, known);
    for (const { characterId, seatId } of players) {
      let sleeper = members.find((member) => member.characterId === characterId)?.sleeper ?? null;
      while (sleeper !== null) {
        // With none to spend it asks for a die of no sides, which the use case refuses.
        const sides = dieToSpend(known.policy, sleeper) ?? 0;
        const reply = await spend(
          userId,
          {
            campaignId,
            characterId,
            sides,
            requestKey: await uuidFromKey(
              sha256,
              `${lineKey}:${characterId}:${spentCount(sleeper)}`,
              0,
            ),
          },
          { kind: 'companion', seatId },
        );
        const healed = reply.ok ? reply.healed : undefined;
        sleeper = healed === undefined ? null : known.policy.afterHitDie(sleeper, sides, healed);
      }
    }
  };
}
