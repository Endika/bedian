import type { SearchAnswer } from '../BoardGateway';

/** What a character says it did when it searched: the roll, and only when nothing was found, that it found nothing. A search that failed and one with nothing to find read the same. */
export const searchText = (name: string, { total, found }: Pick<SearchAnswer, 'total' | 'found'>) =>
  `Buscas con ${name} y sacas ${total}.${found ? '' : ' No encuentras nada.'}`;

/** Why the button of searching cannot be pressed now. */
export const searchWhy = (isGm: boolean): string =>
  isGm ? 'Elige una ficha para buscar con ella' : 'Elige una ficha tuya para buscar con ella';
