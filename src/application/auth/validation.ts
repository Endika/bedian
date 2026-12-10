export const MIN_PASSWORD_LENGTH = 8;

export type CredentialErrors = { email?: string; password?: string };

export const EMAIL_EMPTY_MESSAGE = 'El mapa está en blanco: escribe tu email.';
export const EMAIL_INVALID_MESSAGE = 'Ese pergamino no lleva sello: escribe un email válido.';
export const PASSWORD_SHORT_MESSAGE =
  'La cerradura pide más llaves: la contraseña necesita al menos 8 caracteres.';

function emailError(email: string): string | undefined {
  const trimmed = email.trim();
  if (trimmed === '') return EMAIL_EMPTY_MESSAGE;
  if (!trimmed.includes('@')) return EMAIL_INVALID_MESSAGE;
  return undefined;
}

export function validateCredentials(email: string, password: string): CredentialErrors {
  const errors: CredentialErrors = {};
  const emailMessage = emailError(email);
  if (emailMessage !== undefined) errors.email = emailMessage;
  if (password.length < MIN_PASSWORD_LENGTH) errors.password = PASSWORD_SHORT_MESSAGE;
  return errors;
}

export function hasErrors(errors: object): boolean {
  return Object.keys(errors).length > 0;
}
