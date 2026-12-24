import type { Town } from '../../domain/ambient/Town';
import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { counted } from '../shared/plural';
import type { TownError } from './TownGateway';

const MESSAGES: Readonly<Record<TownError, string>> = {
  forbidden: 'Solo quien dirige la mesa puede ver y cambiar los vecinos.',
  invalid: 'No caben más vecinos: acorta sus textos o quita a alguien.',
  not_ready: 'Los vecinos todavía no están listos en el servidor: vuelve a probar en unos minutos.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export const townErrorMessage = (error: TownError): string => MESSAGES[error];

export const TOWN_NEEDS_NAMES_MESSAGE = 'Cada vecino necesita un nombre.';
export const TOWN_NEEDS_PLACE_MESSAGE =
  'Escribe antes el nombre o la descripción del lugar, para que la IA sepa cómo es.';
export const TOWN_SAVED_MESSAGE = 'Vecinos guardados.';
export const TOWN_WORKING_MESSAGE =
  'El máster está poblando el lugar… Suele tardar de 20 a 40 segundos.';

export const townWrittenMessage = ({ people, talks }: Town): string =>
  `El lugar ya tiene ${counted(people.length, 'vecino', 'vecinos')} y ${counted(talks.length, 'charla', 'charlas')}. Puedes cambiar lo que quieras.`;
