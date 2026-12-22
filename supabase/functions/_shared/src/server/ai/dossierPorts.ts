// Generated from src/server/ai/dossierPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { TokenUsage } from '../../domain/ai/CostLedger.ts';
import type { Dossier } from '../../domain/campaign/dossier/Dossier.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { AiErrorCode } from './gmPorts.ts';

/*
 * The server may not import the application layer, so the shapes it shares with `src/application/ai`
 * are declared here and the function wires the real ones in. A test checks that they fit.
 */

export type TextPrompt = { system: string; user: string };

/** Which spend cap a refused call ran into. */
export type BudgetScope = 'daily' | 'monthly';

export type TextAnswer =
  | { ok: true; text: string; usage: TokenUsage & { model: string } }
  | { ok: false; error: AiErrorCode; scope?: BudgetScope };

/** A model that answers a prompt with text. */
export type TextModelPort = { complete(request: TextPrompt): Promise<TextAnswer> };

export type CreatureRef = { name: string; challengeRating: number };

export type CreatureSource = {
  /** The creatures of the compendium of a profile, or null if there is no such profile. */
  load(profileId: string): Promise<readonly CreatureRef[] | null>;
};

export type CampaignTables = {
  /** The rule profile and the table settings of a campaign, or null if there is no such campaign. */
  load(campaignId: string): Promise<{ profileId: string; tableSettings: TableSettings } | null>;
};

export type DraftInput = {
  request: string;
  tableSettings: TableSettings;
  players: { count: number; levels: readonly number[] };
  creatures: readonly CreatureRef[];
  /** The dossier to complete, when it is not a new one. */
  dossier?: Dossier;
};

export type DraftAnswer =
  | { ok: true; dossier: unknown }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
