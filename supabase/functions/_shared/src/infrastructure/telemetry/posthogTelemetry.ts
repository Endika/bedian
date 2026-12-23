// Generated from src/infrastructure/telemetry/posthogTelemetry.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { silentTelemetry, type Telemetry } from '../../server/telemetry/Telemetry.ts';

const CAPTURE_URL = 'https://eu.i.posthog.com/i/v0/e/';

/** The project is shared with other apps, so every event says which one it is of. */
const APP = 'bedian';

type Options = {
  /** The key of the project, which can only send events. Without it nothing is measured. */
  key: string | undefined;
  /** The function that reports. */
  source: string;
  send: typeof fetch;
  /** Keeps the function alive until the event is sent, after it has answered. */
  waitUntil(sending: Promise<unknown>): void;
};

/** Sends each event to PostHog, in the European Union, with no person behind it. */
export function createPosthogTelemetry({ key, source, send, waitUntil }: Options): Telemetry {
  if (!key) return silentTelemetry;
  const capture = async (event: string, properties: object) => {
    try {
      await send(CAPTURE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          api_key: key,
          event: `${APP}_${event}`,
          distinct_id: `${APP}-server`,
          properties: {
            ...properties,
            app: APP,
            source,
            $process_person_profile: false,
            $geoip_disable: true,
          },
        }),
      });
    } catch {
      // An event that is lost is only an event that is not counted.
    }
  };
  return {
    report: ({ kind, ...properties }) => waitUntil(capture(kind, properties)),
  };
}
