// Generated from src/server/rest/castHandler.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { Character } from '../../domain/character/Character.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { AwardStore, AwardWrite } from '../ai/award.ts';
import { parseCastBody } from './restBody.ts';

/** Why the rules do not let a character cast a spell. */
export type CastRefusal =
  'spell_not_ready' | 'no_slot_needed' | 'no_slots_left' | 'armor_blocks' | 'combat_first';

/** What casting makes of a sheet, or why it cannot. */
export type CastSpell = (
  character: Character,
  profile: RuleProfile,
  spell: { readonly spellId: string; readonly level: number },
) =>
  | ({ readonly ok: true } & Pick<AwardWrite, 'character' | 'line' | 'concentrates'>)
  | { readonly ok: false; readonly code: CastRefusal };

export type CastError =
  | 'invalid_request'
  | 'campaign_not_found'
  | 'invalid_target'
  | 'forbidden'
  | 'cast_by_ai'
  | 'unavailable'
  | 'conflict'
  | CastRefusal;

export type CastReply = { ok: true } | { ok: false; error: CastError };

export type CastDeps = {
  castSpell: CastSpell;
  awards: AwardStore;
  profiles: { load(profileId: string): Promise<RuleProfile | null> };
  tables: { load(campaignId: string): Promise<{ tableSettings: TableSettings } | null> };
};

/** The times a spell is worked out again because the sheet changed meanwhile. */
const ATTEMPTS = 3;

/**
 * Casts a spell of a character for the person who plays it, at a table that a person runs: it spends the slot, begins
 * the concentration and writes the line, all or nothing. Where the AI runs the table, the AI casts what it is told.
 */
export function createCastHandler({ castSpell, awards, profiles, tables }: CastDeps) {
  return async (userId: string, body: unknown): Promise<CastReply> => {
    const refused = (error: CastError): CastReply => ({ ok: false, error });
    const request = parseCastBody(body);
    if (!request) return refused('invalid_request');
    const { campaignId, characterId, requestKey, spellId, level } = request;
    const table = await tables.load(campaignId);
    if (table === null) return refused('campaign_not_found');
    if (table.tableSettings.gmMode === 'ia') return refused('cast_by_ai');
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const sheet = await awards.sheet(campaignId, characterId);
      if (sheet === null) return refused('invalid_target');
      if (sheet.ownerId !== userId) return refused('forbidden');
      if (await awards.done(campaignId, requestKey)) return { ok: true };
      const profile = await profiles.load(sheet.profileId);
      if (profile === null) return refused('unavailable');
      const cast = castSpell(sheet.character, profile, { spellId, level });
      if (!cast.ok) return refused(cast.code);
      const outcome = await awards.write({
        campaignId,
        requestKey,
        character: cast.character,
        updatedAt: sheet.updatedAt,
        line: cast.line,
        concentrates: cast.concentrates,
        castBy: userId,
      });
      if (outcome === 'written') return { ok: true };
    }
    return refused('conflict');
  };
}
