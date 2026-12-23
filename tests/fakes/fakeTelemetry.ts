import type { Telemetry, TelemetryEvent } from '../../src/server/telemetry/Telemetry';

export function createFakeTelemetry(): Telemetry & { readonly events: readonly TelemetryEvent[] } {
  const events: TelemetryEvent[] = [];
  return { events, report: (event) => events.push(event) };
}
