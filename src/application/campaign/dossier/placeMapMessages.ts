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

export const orphanMapMessage = (mapName: string): string =>
  `El mapa «${mapName}» se ha guardado en tu mapoteca, pero el lugar ya no está en el dosier: queda sin enlazar.`;

export const cancelledButKeptMessage = (mapName: string): string =>
  `Has cancelado la espera, pero el mapa «${mapName}» ya se había guardado en tu mapoteca: queda sin enlazar a ningún lugar.`;

export const unsavedMapMessage = (placeName: string, reason: string): string =>
  `El mapa de ${placeName ? `«${placeName}»` : 'este lugar'} está dibujado, pero no se ha guardado. ${reason} Puedes reintentar el guardado sin volver a pedirlo a la IA.`;

export const UNSAVED_BLOCKS_MESSAGE =
  'Hay un mapa dibujado sin guardar: reintenta guardarlo o descártalo antes de generar otro.';

export const DISCARD_MAP_LABEL = 'Descartar el mapa';

export const RETRY_SAVE_LABEL = 'Reintentar guardar el mapa';
