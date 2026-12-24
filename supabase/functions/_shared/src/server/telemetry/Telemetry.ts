// Generated from src/server/telemetry/Telemetry.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { NewAiCall } from '../ai/ports.ts';

/** What the model is asked for: a turn of the game or a piece of the preparation. */
export type AiTask =
  'gm' | 'companion' | 'dossier' | 'companion_draft' | 'map' | 'town' | 'summary';

/** What is measured of a game: numbers and fixed codes, never a text, a person or a campaign. */
export type TelemetryEvent =
  | ({ kind: 'ai_call'; task: AiTask } & Omit<NewAiCall, 'userId' | 'campaignId' | 'role'>)
  | { kind: 'ai_failure'; task: AiTask; code: string }
  | { kind: 'notice'; code: string };

/** Never throws and is never waited for: a game goes on whether or not it is measured. */
export interface Telemetry {
  report(event: TelemetryEvent): void;
}

export const silentTelemetry: Telemetry = { report: () => {} };
