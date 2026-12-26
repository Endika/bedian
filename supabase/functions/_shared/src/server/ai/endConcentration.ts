// Generated from src/server/ai/endConcentration.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ConcentrationStore } from '../combat/concentration.ts';
import type { AwardStore } from './award.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

export type EndConcentration = (context: ToolContext, call: ToolCall) => Promise<ToolResult>;

/** Lets go of the spell that a character of the table keeps up. */
export const createEndConcentration =
  (deps: {
    awards: Pick<AwardStore, 'sheet'>;
    concentrations: Pick<ConcentrationStore, 'of' | 'end'>;
  }): EndConcentration =>
  async ({ campaignId }, call) => {
    const characterId = call.args.characterId as string;
    if ((await deps.awards.sheet(campaignId, characterId)) === null) {
      return fail(call, 'character_not_found');
    }
    const [held] = await deps.concentrations.of([characterId]);
    if (held === undefined) return fail(call, 'not_concentrating');
    await deps.concentrations.end(characterId);
    return succeed(call, { spell: held.spellId });
  };
