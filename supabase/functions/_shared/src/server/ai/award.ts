// Generated from src/server/ai/award.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Character } from '../../domain/character/Character.ts';
import type { AwardLine } from '../../domain/gamelog/award.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { ConcentrationStore } from '../combat/concentration.ts';
import type { ToolCall } from './gmPorts.ts';
import { fail, succeed, type ToolContext, type ToolResult } from './toolResult.ts';

/** A sheet as it was read, to be written only over that same version. */
export type AwardSheet = {
  readonly character: Character;
  readonly profileId: string;
  readonly ownerId: string;
  readonly updatedAt: string;
};

type Held = { readonly spellId: string; readonly level: number };

export type AwardWrite = Pick<AwardSheet, 'character' | 'updatedAt'> & {
  readonly campaignId: string;
  /** The same key twice is written once. */
  readonly requestKey: string;
  readonly line: AwardLine;
  /** Replaces the spell concentrated on before. */
  readonly concentrates?: Held | undefined;
  /** Absent: the line is the AI game master's. */
  readonly castBy?: string | undefined;
};

export type AwardStore = {
  sheet(campaignId: string, characterId: string): Promise<AwardSheet | null>;
  done(campaignId: string, requestKey: string): Promise<boolean>;
  /** Both or neither; `stale` when the sheet changed since it was read. */
  write(award: AwardWrite): Promise<'written' | 'stale'>;
};

export type ReadAwardCall = (
  call: Pick<ToolCall, 'name' | 'args'>,
  character: Character,
  profile: RuleProfile,
  beforeCombat?: boolean,
) =>
  | {
      readonly ok: true;
      readonly character: Character;
      readonly line: AwardLine;
      readonly concentrates?: Held;
      /** What the rules ask for all that is given. */
      readonly price?: string;
    }
  | { readonly ok: false; readonly code: string; readonly detail: string };

export type AwardDeps = {
  readonly readCall: ReadAwardCall;
  readonly awards: AwardStore;
  readonly concentrations: Pick<ConcentrationStore, 'of'>;
  readonly profiles: { load(profileId: string): Promise<RuleProfile | null> };
};

export type GiveAward = (
  context: ToolContext,
  call: ToolCall,
  requestKey: string,
  /** Foes stand in sight and no combat runs yet. */
  beforeCombat?: boolean,
) => Promise<ToolResult>;

const ATTEMPTS = 3;

export const createAward =
  ({ readCall, awards, concentrations, profiles }: AwardDeps): GiveAward =>
  async ({ campaignId }, call, requestKey, beforeCombat) => {
    if (await awards.done(campaignId, requestKey)) return succeed(call, {});
    for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
      const sheet = await awards.sheet(campaignId, call.args.characterId as string);
      if (sheet === null) return fail(call, 'character_not_found');
      const profile = await profiles.load(sheet.profileId);
      if (profile === null) return fail(call, 'unavailable');
      const read = readCall(call, sheet.character, profile, beforeCombat);
      if (!read.ok) return fail(call, read.code, {}, read.detail);
      const { character, line, concentrates, price } = read;
      const dropped =
        concentrates &&
        (await concentrations.of([character.id])).find(
          ({ spellId }) => spellId !== concentrates.spellId,
        );
      const outcome = await awards.write({
        campaignId,
        requestKey,
        character,
        updatedAt: sheet.updatedAt,
        line,
        concentrates,
      });
      if (outcome === 'written') {
        return succeed(call, {
          character: character.name,
          what: line.what,
          amount: line.amount,
          ...(price !== undefined && { priceInTheRules: price }),
          ...(dropped && { endsItsConcentrationOn: dropped.spellId }),
        });
      }
    }
    return fail(call, 'conflict');
  };
