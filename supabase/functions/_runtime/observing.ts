import { createPosthogTelemetry } from '../_shared/src/infrastructure/telemetry/posthogTelemetry.ts';
import { measuredLog } from '../_shared/src/server/telemetry/measured.ts';

// Supabase's runtime offers it; Deno's own types do not know it.
declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

/** Lets a work go on after the answer was given. */
export const background = (work: Promise<void>): void => EdgeRuntime.waitUntil(work);

/** The telemetry of a function and its log. It measures nothing without `POSTHOG_KEY`. */
export function observing(source: string) {
  const telemetry = createPosthogTelemetry({
    key: Deno.env.get('POSTHOG_KEY'),
    source,
    send: fetch,
    waitUntil: (sending) => EdgeRuntime.waitUntil(sending),
  });
  const log = (line: string) => console.error(`${source}: ${line}`);
  return { telemetry, log, onFault: measuredLog(log, telemetry) };
}
