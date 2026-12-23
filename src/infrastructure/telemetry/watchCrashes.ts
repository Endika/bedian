import { crashReport } from '../../application/telemetry/crashReport';
import type { Capture } from './posthogCapture';

type Signals = { globalPrivacyControl?: unknown; doNotTrack?: unknown };

/** Whoever has the browser ask not to be tracked, in either of its ways, is never measured. */
export const asksNotToBeTracked = ({ globalPrivacyControl, doNotTrack }: Signals): boolean =>
  globalPrivacyControl === true || doNotTrack === '1';

/** Tells each error of the web that nothing caught, once each: an error that repeats is one problem. */
export function watchCrashes(target: Window, capture: Capture, version: string): void {
  const told = new Set<string>();
  const tell = (error: unknown) => {
    const report = crashReport(error, target.location);
    const place = report?.frames[0];
    if (place === undefined || told.has(place)) return;
    told.add(place);
    void capture('web_crash', { ...report, version });
  };
  target.addEventListener('error', ({ error }) => tell(error));
  target.addEventListener('unhandledrejection', ({ reason }) => tell(reason));
}
