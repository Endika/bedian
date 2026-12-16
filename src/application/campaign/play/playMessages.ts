export const NO_DOSSIER_MESSAGE =
  'Esta campaña aún no tiene dosier: escribe sus escenas allí y vuelve para jugarlas.';
export const NO_SCENES_MESSAGE =
  'El dosier no tiene escenas. Añádelas en el dosier, o improvisa una aquí abajo.';
export const UNREADABLE_DOSSIER_MESSAGE =
  'El dosier guardado está dañado y no se puede abrir: arréglalo en el dosier antes de jugar.';
export const IMPROVISED_NAME_MESSAGE = 'Ponle un nombre a la escena.';
export const SCENE_ADDED_MESSAGE = 'Escena añadida al dosier.';

export const NO_GROUP_MESSAGE = 'La mesa está en la escena. No había fichas del grupo que llevar.';

export const groupArrivedMessage = (detail: string): string =>
  `La mesa está en la escena. ${detail}`;

export const groupStayedMessage = (reason: string): string =>
  `La mesa ya está en la escena, pero el grupo no ha podido cruzar. ${reason}`;

export const NO_ROOM_FOR_GROUP_REASON =
  'En el mapa no cabe el grupo entero: haz sitio y llévalo desde la mesa.';

export const SCENE_NOT_NOTED_MESSAGE = 'No hemos podido apuntarla como la escena actual.';
