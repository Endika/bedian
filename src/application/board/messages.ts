import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { MAP_LIMIT, type MapStoreError } from './MapRepository';

const MESSAGES: Record<MapStoreError, string> = {
  not_found: 'Este mapa no está en el archivo: no hemos encontrado ese plano.',
  conflict:
    'Dos manos han trazado el mismo plano a la vez: el mapa ha cambiado en otro sitio mientras lo tenías abierto.',
  too_many: `La mapoteca está llena: has llegado al máximo de ${MAP_LIMIT} mapas. Borra alguno para crear otro.`,
  invalid:
    'El trazo se ha torcido: este mapa no encaja con las reglas del tablero y no se puede guardar ni abrir.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function mapErrorMessage(error: MapStoreError): string {
  return MESSAGES[error];
}

export const DRAFT_KEPT_MESSAGE =
  'El escriba no encuentra la biblioteca: tu mapa sigue aquí, guárdalo cuando vuelva la conexión.';
