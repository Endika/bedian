import type { SearchAnswer } from '../BoardGateway';

/** A failed search and one with nothing to find read the same. */
export const searchText = (name: string, { total, found }: Pick<SearchAnswer, 'total' | 'found'>) =>
  `Buscas con ${name} y sacas ${total}.${found ? '' : ' No encuentras nada.'}`;

export const searchWhy = (isGm: boolean): string =>
  isGm ? 'Elige una ficha para buscar con ella' : 'Elige una ficha tuya para buscar con ella';
