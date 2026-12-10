export const MAX_DISPLAY_NAME_LENGTH = 40;
export const DELETE_CONFIRMATION = 'BORRAR';
export const EXPORT_FILE_NAME = 'bedian-mis-datos.json';

export const NAME_EMPTY_MESSAGE =
  'Una persona sin nombre no cabe en la crónica: escribe un nombre visible.';
export const NAME_TOO_LONG_MESSAGE =
  'El heraldo no sabe pronunciarlo: usa 40 caracteres como máximo.';

export function validateDisplayName(name: string): string | undefined {
  const length = name.trim().length;
  if (length === 0) return NAME_EMPTY_MESSAGE;
  if (length > MAX_DISPLAY_NAME_LENGTH) return NAME_TOO_LONG_MESSAGE;
  return undefined;
}

export function isDeleteConfirmed(typed: string): boolean {
  return typed === DELETE_CONFIRMATION;
}
