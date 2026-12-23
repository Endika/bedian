// Generated from src/infrastructure/telemetry/posthogTelemetry.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { silentTelemetry, type Telemetry } from '../../server/telemetry/Telemetry.ts';
import { posthogCapture } from './posthogCapture.ts';

type Options = {
  /** Without a key nothing is measured. */
  key: string | undefined;
  /** The function that reports. */
  source: string;
  send: typeof fetch;
  /** Keeps the function alive until the event is sent, after it has answered. */
  waitUntil(sending: Promise<unknown>): void;
};

export function createPosthogTelemetry({ key, source, send, waitUntil }: Options): Telemetry {
  if (!key) return silentTelemetry;
  const capture = posthogCapture({ key, source, send });
  return {
    report: ({ kind, ...properties }) => waitUntil(capture(kind, properties)),
  };
}
