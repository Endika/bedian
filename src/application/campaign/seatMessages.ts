import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { SEAT_LIMIT, type SeatError } from './CampaignSeats';

const MESSAGES: Record<SeatError, string> = {
  forbidden:
    'Esa jugada no te toca: solo quien dirige la mesa, o quien ocupa la plaza, puede hacerla.',
  invalid:
    'La plaza ya no está como la recordabas: otra persona la ha movido. Recarga la mesa e inténtalo de nuevo.',
  too_many: `La mesa está llena: caben ${SEAT_LIMIT} plazas y no hay sitio para más.`,
  invalid_invitation:
    'Este pergamino ha caducado o ya se usó: pide otra invitación a quien dirige la mesa.',
  own_campaign:
    'Eres el máster de esta campaña: tu plaza se gestiona desde Plazas, no con una invitación.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function seatErrorMessage(error: SeatError): string {
  return MESSAGES[error];
}

export const MISSING_INVITE_MESSAGE =
  'Este enlace no trae ninguna invitación: está incompleto. Pide a quien dirige la mesa que te lo envíe otra vez.';

export const FULL_TABLE_MESSAGE = `La mesa está llena: ${SEAT_LIMIT} plazas es el máximo. Quita una para añadir otra.`;
