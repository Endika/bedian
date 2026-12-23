// Generated from src/infrastructure/telemetry/posthogCapture.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
const CAPTURE_URL = 'https://eu.i.posthog.com/i/v0/e/';

/** The project is shared with other apps, so every event says which one it is of. */
const APP = 'bedian';

type Options = {
  /** The key of the project, which can only send events. */
  key: string;
  /** Who reports: a function of the server, or the web. */
  source: string;
  send: typeof fetch;
};

export type Capture = (event: string, properties: object) => Promise<void>;

/** Sends events to PostHog, in the European Union, with no person or address behind them. It never throws. */
export function posthogCapture({ key, source, send }: Options): Capture {
  return async (event, properties) => {
    try {
      await send(CAPTURE_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
        body: JSON.stringify({
          api_key: key,
          event: `${APP}_${event}`,
          distinct_id: `${APP}-${source}`,
          properties: {
            ...properties,
            app: APP,
            source,
            $process_person_profile: false,
            $geoip_disable: true,
            $ip: '0.0.0.0',
          },
        }),
      });
    } catch {
      // An event that is lost is only an event that is not counted.
    }
  };
}
