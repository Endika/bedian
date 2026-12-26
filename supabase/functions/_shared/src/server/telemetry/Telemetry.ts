// Generated from src/server/telemetry/Telemetry.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NewAiCall } from '../ai/ports.ts';

export type AiTask =
  'gm' | 'companion' | 'dossier' | 'companion_draft' | 'map' | 'town' | 'summary';

/** Numbers and fixed codes, never a text, a person or a campaign. */
export type TelemetryEvent =
  | ({ kind: 'ai_call'; task: AiTask } & Omit<NewAiCall, 'userId' | 'campaignId' | 'role'>)
  | { kind: 'ai_failure'; task: AiTask; code: string }
  | { kind: 'notice'; code: string };

/** Never throws and is never waited for. */
export interface Telemetry {
  report(event: TelemetryEvent): void;
}

export const silentTelemetry: Telemetry = { report: () => {} };
