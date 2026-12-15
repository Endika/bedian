// Generated from src/server/ai/companionDraftPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { RuleProfile } from '../../domain/rules/RuleProfile.ts';
import type { BudgetScope } from './dossierPorts.ts';
import type { AiErrorCode } from './gmPorts.ts';

export type CompanionProfiles = {
  /** The rules of a profile, or null if there is no such profile. */
  load(profileId: string): Promise<RuleProfile | null>;
};

export type CompanionDraftInput = {
  concept: string;
  level: number;
  tableSettings: TableSettings;
  profile: RuleProfile;
};

export type CompanionDraftAnswer =
  | { ok: true; companion: unknown }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
