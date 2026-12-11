import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { CAMPAIGN_LIMIT, type CampaignStoreError } from './CampaignAccess';

const MESSAGES: Record<CampaignStoreError, string> = {
  too_many: `La estantería de campañas está llena: has llegado al máximo de ${CAMPAIGN_LIMIT}. Pide ayuda al gremio de escribas si necesitas hueco para otra.`,
  invalid:
    'El mapa de la mesa está emborronado: el perfil de reglas no es válido y no se puede abrir la campaña.',
  forbidden: 'Esa decisión es del máster: solo quien dirige la mesa puede cambiar sus ajustes.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function campaignErrorMessage(error: CampaignStoreError): string {
  return MESSAGES[error];
}
