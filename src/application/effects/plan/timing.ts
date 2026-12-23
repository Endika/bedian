import type { Options, Timing } from './Plan';

const MELEE_MS = 200;
const BASE_FLIGHT_MS = 180;
const CELL_FLIGHT_MS = 25;
const MAX_FLIGHT_MS = 450;
const SHORT_FLIGHT_MS = 140;
const IMPACT_MS = 300;
const READ_MS = 800;
const SHORT_IMPACT_MS = 220;
const SHORT_READ_MS = 500;
const CALM_MS = 900;
const SHORT_CALM_MS = 500;
const AFTER_IMPACT_MS = 250;

/** Closer than this, the bursts would flash more than three times a second. */
const MIN_GAP_MS = 340;
const CALM_GAP_MS = 600;

export function travelMs(melee: boolean, cells: number, short: boolean): number {
  if (short) return SHORT_FLIGHT_MS;
  if (melee) return MELEE_MS;
  return Math.min(MAX_FLIGHT_MS, Math.round(BASE_FLIGHT_MS + CELL_FLIGHT_MS * cells));
}

const impactMsOf = ({ calm, short }: Options): number => {
  if (calm) return short ? SHORT_CALM_MS : CALM_MS;
  return short ? SHORT_IMPACT_MS : IMPACT_MS;
};

const readMsOf = (options: Options, impactMs: number): number => {
  if (options.calm) return impactMs;
  return options.short ? SHORT_READ_MS : READ_MS;
};

const gapOf = ({ calm, short }: Options, impactAt: number): number => {
  if (short) return MIN_GAP_MS;
  return calm ? CALM_GAP_MS : Math.max(MIN_GAP_MS, impactAt + AFTER_IMPACT_MS);
};

export function timingOf(options: Options, travel: number): Timing {
  const impactAt = options.calm ? 0 : travel;
  const impactMs = impactMsOf(options);
  const readMs = readMsOf(options, impactMs);
  return {
    calm: options.calm,
    impactAt,
    impactMs,
    readMs,
    length: impactAt + readMs,
    gap: gapOf(options, impactAt),
  };
}
