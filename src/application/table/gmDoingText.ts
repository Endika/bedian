import type { GmDoing } from '../../domain/campaign/gmDoing';

/** Follows «El máster está…» or «El máster estaba…». */
export const GM_DOING_TEXT: Record<GmDoing, string> = {
  reading: 'leyendo la escena',
  looking: 'mirando el lugar',
  moving: 'moviendo las fichas',
  travelling: 'llevando al grupo a otro lugar',
  fighting: 'llevando el combate',
  resolving: 'resolviendo lo que habéis hecho',
  telling: 'preparando lo que va a contar',
};
