import type { TableSettings } from '../../domain/campaign/tableSettings';
import type { RuleProfile } from '../../domain/rules/RuleProfile';
import type { BudgetScope } from './dossierPorts';
import type { AiErrorCode } from './gmPorts';

export type CompanionProfiles = {
  /** The rules of a profile, or null if there is no such profile. */
  load(profileId: string): Promise<RuleProfile | null>;
};

export type StoryCast = {
  /** The names of the people of the story, whom nobody new may be mistaken for. */
  names(campaignId: string): Promise<readonly string[]>;
};

export type CompanionDraftInput = {
  concept: string;
  level: number;
  tableSettings: TableSettings;
  profile: RuleProfile;
  taken: readonly string[];
};

export type CompanionDraftAnswer =
  | { ok: true; companion: unknown }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
