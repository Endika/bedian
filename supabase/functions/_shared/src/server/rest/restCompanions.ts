// Generated from src/server/rest/restCompanions.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { uuidFromKey } from '../combat/uuidFromKey.ts';
import { createSpendHandler } from './restHandler.ts';
import { dieToSpend, spentCount } from './restPlan.ts';
import { type ApplyDeps, knownOf, readTable } from './restTable.ts';

/**
 * The characters that an AI plays spend their hit dice by rule in the short rest that is open, through the same use
 * case as a person, which refuses whoever the window does not name, and in their own name in the record. They spend while they miss at least the average of
 * a die. Each die is spent under a key made of the key of the rest, the character and the dice it has spent so far, so
 * doing it all again meets the dice already spent and goes on with the next.
 */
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
