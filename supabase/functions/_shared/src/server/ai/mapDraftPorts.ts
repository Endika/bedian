// Generated from src/server/ai/mapDraftPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Side } from '../../domain/board/passages.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { BudgetScope } from './dossierPorts.ts';
import type { AiErrorCode } from './gmPorts.ts';

export type MapJson = { name: string; schemaVersion: number; data: unknown };

export type MapDraftInput = {
  request: string;
  tableSettings: TableSettings;
  secrets: boolean;
  /** Null when the party comes from nowhere in particular. */
  arriveBy: Side | null;
};

export type ArrivalPort = {
  /** Null when the party stands by no side of its map. */
  sideFor(campaignId: string): Promise<Side | null>;
};

export type MapDraftAnswer =
  | { ok: true; map: MapJson }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
