export const MISSING_MAP_MESSAGE =
  'El mapa de este lugar ya no está en tu mapoteca: se ha borrado o es de otra cuenta. Elige otro, genera uno nuevo o quita el enlace.';

export const EMPTY_LIBRARY_MESSAGE = 'Tu mapoteca está vacía: genera un mapa o dibuja uno antes.';

export const LOADING_MAPS_MESSAGE = 'Abriendo tu mapoteca…';

export const madeMessage = (mapName: string): string =>
  `Se ha creado el mapa «${mapName}» en tu mapoteca y se ha enlazado al lugar. Guarda el dosier para conservar el enlace.`;

export const pickedMessage = (mapName: string): string =>
  `Se ha enlazado el mapa «${mapName}» al lugar.`;

export const unlinkedMessage = 'Se ha quitado el enlace al mapa. El mapa sigue en tu mapoteca.';

export const SAVE_WAITS_FOR_MAP_MESSAGE =
  'El máster aún está dibujando un mapa: espera a que termine, o cancela la espera, para guardar.';
