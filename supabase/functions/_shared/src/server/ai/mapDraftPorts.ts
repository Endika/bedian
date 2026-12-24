// Generated from src/server/ai/mapDraftPorts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { Side } from '../../domain/board/passages.ts';
import type { TableSettings } from '../../domain/campaign/tableSettings.ts';
import type { BudgetScope } from './dossierPorts.ts';
import type { AiErrorCode } from './gmPorts.ts';

/** The map as it travels: the name of the place and the columns of the stored map, which the browser reads again with the rules of every map. */
export type MapJson = { name: string; schemaVersion: number; data: unknown };

export type MapDraftInput = {
  request: string;
  tableSettings: TableSettings;
  secrets: boolean;
  /** The side of the map the party comes in by, or null when it comes from nowhere in particular. */
  arriveBy: Side | null;
};

/** Where the party of a table is about to come from. */
export type ArrivalPort = {
  /** The side it would come into another place by, from where it stands now; null when it stands by no side of its map. */
  sideFor(campaignId: string): Promise<Side | null>;
};

export type MapDraftAnswer =
  | { ok: true; map: MapJson }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
