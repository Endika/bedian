import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import { CHARACTER_LIMIT, type CharacterStoreError } from './CharacterRepository';

const MESSAGES: Record<CharacterStoreError, string> = {
  not_found: 'Este pergamino no está en el archivo: no hemos encontrado ese personaje.',
  conflict:
    'Dos escribas han tocado el mismo pergamino: la ficha ha cambiado en otro sitio. Vuelve a abrirla y repite el cambio.',
  too_many: `La biblioteca está llena: has llegado al máximo de ${CHARACTER_LIMIT} personajes. Borra alguno para crear otro.`,
  invalid:
    'La tinta se ha corrido: esta ficha no encaja con las reglas del perfil y no se puede guardar ni abrir.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function characterErrorMessage(error: CharacterStoreError): string {
  return MESSAGES[error];
}
