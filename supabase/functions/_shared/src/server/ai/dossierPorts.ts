// Generated from src/server/ai/dossierPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenUsage } from '../../domain/ai/CostLedger.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { AiErrorCode } from './gmPorts.ts';

/* The server may not import the application layer, so shared shapes live here. */

export type TextPrompt = { system: string; user: string };

export type BudgetScope = 'daily' | 'monthly';

export type TextAnswer =
  | { ok: true; text: string; usage: TokenUsage & { model: string } }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope };

export type TextModelPort = { complete(request: TextPrompt): Promise<TextAnswer> };

export type CreatureRef = { name: string; challengeRating: number };

export type CreatureSource = {
  /** Null if there is no such profile. */
  load(profileId: string): Promise<readonly CreatureRef[] | null>;
};

export type CampaignTables = {
  /** Null if there is no such campaign. */
  load(campaignId: string): Promise<{ profileId: string; tableSettings: TableSettings } | null>;
};

export type DraftInput = {
  request: string;
  tableSettings: TableSettings;
  players: { count: number; levels: readonly number[] };
  creatures: readonly CreatureRef[];
  /** Set to complete one rather than write a new one. */
  dossier?: Dossier;
};

export type DraftAnswer =
  | { ok: true; dossier: unknown }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
