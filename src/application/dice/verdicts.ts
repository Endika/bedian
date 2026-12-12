import type { HitVerdict } from '../../domain/dice/RollOutcome';

export const HIT_LABELS: Record<HitVerdict, string> = {
  hits: 'golpea',
  'hits-if-slow': 'golpea si es lento',
  miss: 'falla',
};

export const SUCCESS_LABEL = 'éxito';
export const FAILURE_LABEL = 'fallo';
