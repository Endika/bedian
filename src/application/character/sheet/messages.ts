import { formatNumber } from '../../compendium/format';

export const LIST_TITLE = 'Tus personajes';
export const LIST_LEAD =
  'Aquí duermen tus pergaminos de aventura: abre uno para jugar, repasar su ficha o subirlo de nivel.';
export const LIST_EMPTY =
  'El archivo está vacío: todavía no hay ningún pergamino. Crea tu primer personaje y empieza la aventura.';
export const LIST_LOAD_ERROR =
  'Los cuervos mensajeros no llegan: no se ha podido abrir el archivo de personajes. Inténtalo de nuevo.';
export const UNREADABLE =
  'Este pergamino está ilegible: la tinta se ha corrido y no podemos leerlo. Puedes borrarlo del archivo.';
export const SHEET_LOAD_ERROR =
  'Los cuervos mensajeros no llegan: no se ha podido abrir la ficha. Inténtalo de nuevo.';

export const UNSAVED = 'Hay cambios sin guardar.';
export const SAVED = 'Cambios guardados en la ficha.';
export const SAVING = 'Guardando…';
export const RELOAD_HINT = 'Recargar la ficha';
export const RELOADED = 'Ficha recargada: ves de nuevo lo último que quedó guardado.';

/** What is missing to level up, with the verb agreeing with the number: «Te falta 1 PX», «Te faltan 20 PX». */
export const experienceMissing = (missing: number): string =>
  missing === 1 ? 'falta 1 PX' : `faltan ${formatNumber(missing)} PX`;

export const DELETE_TITLE = '¿Borrar este personaje?';
export const DELETE_BODY =
  'El pergamino se quemará para siempre: la ficha y todo lo que contiene desaparecerán y no se podrán recuperar.';
/** What a person hears when a character is deleted from the list. */
export const burned = (label: string): string => `Pergamino quemado: ${label}.`;
export const DELETE_FAILED =
  'El fuego no prende: no hemos podido borrar el pergamino. Inténtalo de nuevo.';

/** What a person hears when the hit points change, for the screen reader. */
export function hitPointsAnnouncement(current: number, maximum: number, temporary: number): string {
  const base = `Puntos de golpe: ${current} de ${maximum}.`;
  return temporary > 0 ? `${base} Temporales: ${temporary}.` : base;
}
