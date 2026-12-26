import type { GmMode } from '../../domain/campaign/tableSettings';

const LABELS: Record<GmMode, string> = {
  ia: 'A partir de aquí dirige la IA',
  copiloto: 'A partir de aquí dirige quien hace de máster, con la IA de copiloto',
  humano: 'A partir de aquí dirige quien hace de máster',
};

export const gmModeLabel = (mode: GmMode): string => LABELS[mode];
