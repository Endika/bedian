import { expect, test } from 'vitest';
import {
  authErrorMessage,
  CONFIRMATION_SENT_MESSAGE,
  GOOGLE_FAILED_MESSAGE,
  NETWORK_MESSAGE,
  UNCONFIGURED_MESSAGE,
  UNKNOWN_MESSAGE,
} from '../../../src/application/auth/messages';

test('each auth error has its Spanish message', () => {
  expect(authErrorMessage('invalid_credentials')).toBe(
    'La puerta no se abre: email o contraseña incorrectos.',
  );
  expect(authErrorMessage('email_not_confirmed')).toBe(
    'Aún no has cruzado el umbral: confirma tu email antes de entrar (revisa tu correo).',
  );
  expect(authErrorMessage('network')).toBe(
    'Los cuervos mensajeros no llegan: no hay conexión. Inténtalo de nuevo.',
  );
  expect(authErrorMessage('unknown')).toBe(
    'Un dragón se ha comido la respuesta: algo ha fallado. Inténtalo de nuevo.',
  );
});

test('shared messages are exact', () => {
  expect(NETWORK_MESSAGE).toBe(authErrorMessage('network'));
  expect(UNKNOWN_MESSAGE).toBe(authErrorMessage('unknown'));
  expect(UNCONFIGURED_MESSAGE).toBe(
    'La taberna está cerrada: el servicio no está disponible ahora mismo. Inténtalo más tarde.',
  );
  expect(GOOGLE_FAILED_MESSAGE).toBe(
    'El portal de Google no se abre: no hemos podido empezar. Inténtalo de nuevo.',
  );
  expect(CONFIRMATION_SENT_MESSAGE).toBe('Te hemos enviado un email para confirmar la cuenta.');
});
