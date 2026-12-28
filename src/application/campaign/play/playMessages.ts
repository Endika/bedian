import { counted } from '../../shared/plural';
export const NO_DOSSIER_MESSAGE =
  'Esta campaña aún no tiene dosier: escribe sus escenas allí y vuelve para jugarlas.';
export const NO_SCENES_MESSAGE =
  'El dosier no tiene escenas. Añádelas en el dosier, o improvisa una aquí abajo.';
export const UNREADABLE_DOSSIER_MESSAGE =
  'El dosier guardado está dañado y no se puede abrir: arréglalo en el dosier antes de jugar.';
export const IMPROVISED_NAME_MESSAGE = 'Ponle un nombre a la escena.';
export const IMPROVISED_MADE_MESSAGE =
  'Escena improvisada preparada. Ya puedes llevar al grupo a ella.';

export const IMPROVISED_REUSED_MESSAGE =
  'Ese mapa ya tenía su tablero en esta campaña: es el mismo, tal como quedó. Ya puedes llevar al grupo a él.';

export const NO_GROUP_MESSAGE = 'La mesa está en la escena. No había fichas del grupo que llevar.';

export const groupArrivedMessage = (moved: number, elsewhere = 0): string =>
  `La mesa está en la escena y el grupo ha llegado con ella (${counted(moved, 'ficha', 'fichas')}).${
    elsewhere > 0
      ? ` Aún quedan fichas del grupo en ${elsewhere === 1 ? 'otro tablero' : `otros ${elsewhere} tableros`}: llévalas desde la mesa si hacen falta.`
      : ''
  }`;

export const groupStayedMessage = (reason: string): string =>
  `La mesa ya está en la escena, pero el grupo no ha podido cruzar. ${reason}`;

export const SCENE_NOT_NOTED_MESSAGE = 'No hemos podido apuntarla como la escena actual.';

export const NEXT_WITHOUT_PLACE_MESSAGE =
  'La siguiente escena no tiene lugares con mapa. Dibújalos en «Gestionar la partida».';
