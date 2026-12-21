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

export const HUMAN_CHECK_FAILED_MESSAGE =
  'No hemos podido comprobar que eres una persona. Inténtalo de nuevo.';

export const RESET_REQUESTED_MESSAGE =
  'Si hay una cuenta con ese email, te hemos enviado un enlace para elegir otra contraseña. Revisa tu correo (y la carpeta de spam).';
export const PASSWORD_CHANGED_MESSAGE = 'Contraseña cambiada.';
export const RESET_EXPIRED_MESSAGE = 'Este pergamino ha caducado: pide otro enlace.';

const MESSAGES: Record<AuthError, string> = {
  invalid_credentials: 'La puerta no se abre: email o contraseña incorrectos.',
  email_not_confirmed:
    'Aún no has cruzado el umbral: confirma tu email antes de entrar (revisa tu correo).',
  too_many_requests: 'Los cuervos están agotados: espera un rato antes de pedir otro enlace.',
  captcha_failed: HUMAN_CHECK_FAILED_MESSAGE,
  same_password: 'Esa ya era tu contraseña: elige una distinta.',
  weak_password:
    'La cerradura pide una llave más fuerte: esa contraseña es demasiado fácil de adivinar. Elige otra.',
  session_expired: 'La puerta se ha cerrado: tu sesión ha caducado. Vuelve a entrar.',
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

export function authErrorMessage(error: AuthError): string {
  return MESSAGES[error];
}
