import { posthogCapture } from '../infrastructure/telemetry/posthogCapture';
import { asksNotToBeTracked, watchCrashes } from '../infrastructure/telemetry/watchCrashes';

/** Starts telling the errors of the web. Without a key, or for whoever asks not to be tracked, it does nothing. */
export function reportCrashes(target: Window, key: string | undefined, version: string): void {
  if (!key || asksNotToBeTracked(target.navigator)) return;
  const capture = posthogCapture({ key, source: 'web', send: (...args) => fetch(...args) });
  watchCrashes(target, capture, version);
}
