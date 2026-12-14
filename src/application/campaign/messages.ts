import {
  type CampaignTitleIssue,
  MAX_CAMPAIGN_TITLE_LENGTH,
} from '../../domain/campaign/campaignTitle';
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

const TITLE_MESSAGES: Record<CampaignTitleIssue, string> = {
  empty: 'Una campaña sin nombre es un pergamino en blanco: ponle un título.',
  too_long: `El título no cabe en la portada: como mucho ${MAX_CAMPAIGN_TITLE_LENGTH} caracteres.`,
};

export function campaignTitleMessage(issue: CampaignTitleIssue): string {
  return TITLE_MESSAGES[issue];
}

const NOT_FOUND = 'Esta campaña no está en tu estantería: no existe o no te sientas a su mesa.';

/** For reading a campaign, where `forbidden` only says the person has no seat at it. */
export function campaignLoadMessage(error: CampaignStoreError): string {
  return error === 'forbidden' ? NOT_FOUND : campaignErrorMessage(error);
}
