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

export const fallenMessage = (name: string) => `${name} llega con 0 puntos de golpe.`;
export const healedMessage = (name: string) => `${name} recupera todos sus puntos de golpe.`;

export const PICK_TITLE = 'Elige tu personaje';
export const PICK_LEAD =
  'Tu plaza aún no tiene personaje. Elige una de tus fichas o crea una nueva; quien dirige la mesa podrá cambiarla después.';
export const CHANGE_TITLE = 'Cambiar de personaje';
export const CHANGE_LEAD =
  'Elige otra de tus fichas para esta plaza; la que juega ahora dejará de jugarla. Quien dirige la mesa también puede cambiarla.';
export const PICK_CURRENT = '(actual)';
export const PICK_CANCEL = 'Cancelar';
export const PICK_NONE =
  'No tienes ninguna ficha disponible para esta mesa. Crea una y volverás aquí con ella elegida.';
export const PICK_CREATE = 'Crear uno nuevo';
export const PICK_LOAD_ERROR =
  'No he podido abrir tus personajes. Comprueba tu conexión e inténtalo de nuevo.';
export const pickedMessage = (name: string) => `${name} ya juega en tu plaza.`;
