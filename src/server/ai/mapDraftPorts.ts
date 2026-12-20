import type { TableSettings } from '../../domain/campaign/tableSettings';
import type { BudgetScope } from './dossierPorts';
import type { AiErrorCode } from './gmPorts';

/** The map as it travels: the name of the place and the columns of the stored map, which the browser reads again with the rules of every map. */
export type MapJson = { name: string; schemaVersion: number; data: unknown };

export type MapDraftInput = { request: string; tableSettings: TableSettings; secrets: boolean };

export type MapDraftAnswer =
  | { ok: true; map: MapJson }
  | { ok: false; error: 'invalid_draft' | AiErrorCode; scope?: BudgetScope };
