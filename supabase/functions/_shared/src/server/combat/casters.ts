// Generated from src/server/combat/casters.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { DirectSpell } from '../../domain/character/DirectSpell.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { ConcentrationStore } from './concentration.ts';
import type { CastError, Casters } from './ports.ts';

export type ReadSpell = (
  character: Character,
  profile: RuleProfile,
  spell: {
    readonly spellId: string;
    readonly level?: number | undefined;
    readonly keptAt?: number | undefined;
    readonly metamagic?: string | undefined;
  },
) =>
  | { readonly ok: true; readonly spell: DirectSpell }
  | { readonly ok: false; readonly code: CastError };

export function createCasters(deps: {
  sheets: {
    sheet(
      campaignId: string,
      characterId: string,
    ): Promise<{ readonly character: Character; readonly profileId: string } | null>;
  };
  profiles: { load(profileId: string): Promise<RuleProfile | null> };
  concentrations: Pick<ConcentrationStore, 'of'>;
  readSpell: ReadSpell;
}): Casters {
  return {
    async ready(campaignId, characterId, spell) {
      const sheet = await deps.sheets.sheet(campaignId, characterId);
      const profile = sheet && (await deps.profiles.load(sheet.profileId));
      if (!profile) return { ok: false, error: 'unavailable' };
      const [kept] = await deps.concentrations.of([characterId]);
      const keptAt = kept?.spellId === spell.spellId ? kept.level : undefined;
      const read = deps.readSpell(sheet.character, profile, { ...spell, keptAt });
      return read.ok ? read : { ok: false, error: read.code };
    },
  };
}
