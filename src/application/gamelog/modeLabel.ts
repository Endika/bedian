import type { GmMode } from '../../domain/campaign/tableSettings';

const LABELS: Record<GmMode, string> = {
  ia: 'A partir de aquí dirige la IA',
  copiloto: 'A partir de aquí dirige quien hace de máster, con la IA de copiloto',
  humano: 'A partir de aquí dirige quien hace de máster',
};

/** What the separator of the chat says where the mode of the game master changes. */
export const gmModeLabel = (mode: GmMode): string => LABELS[mode];
