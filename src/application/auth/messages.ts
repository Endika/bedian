import type { AuthError } from './AuthGateway';

export const NETWORK_MESSAGE =
  'Los cuervos mensajeros no llegan: no hay conexión. Inténtalo de nuevo.';
export const UNKNOWN_MESSAGE =
  'Un dragón se ha comido la respuesta: algo ha fallado. Inténtalo de nuevo.';
export const UNCONFIGURED_MESSAGE =
  'La taberna está cerrada: el servicio no está disponible ahora mismo. Inténtalo más tarde.';
export const GOOGLE_FAILED_MESSAGE =
  'El portal de Google no se abre: no hemos podido empezar. Inténtalo de nuevo.';
export const CONFIRMATION_SENT_MESSAGE = 'Te hemos enviado un email para confirmar la cuenta.';

const MESSAGES: Record<AuthError, string> = {
  invalid_credentials: 'La puerta no se abre: email o contraseña incorrectos.',
  email_not_confirmed:
    'Aún no has cruzado el umbral: confirma tu email antes de entrar (revisa tu correo).',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function authErrorMessage(error: AuthError): string {
  return MESSAGES[error];
}
