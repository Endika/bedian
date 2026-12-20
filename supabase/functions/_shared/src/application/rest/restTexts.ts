// Generated from src/application/rest/restTexts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { RestedPerson } from '../gamelog/GameEvent.ts';
import type { RestError, RestMember } from './RestGateway.ts';

export const dayLabel = (day: number): string => `Día ${day}`;

export const REST_TITLE = 'Descansar';

/** The label of the button that ends the day. */
export const endDayLabel = (day: number): string => `Terminar el día ${day}`;

const REST_KIND = 'Descanso largo';

export const REST_INTRO =
  'Se cierra el día con un descanso largo: quien descansa recupera los puntos de golpe y los dados de golpe gastados, pierde los puntos de golpe temporales y baja un nivel de cansancio. Con un combate en marcha no se puede.';

export const SPELLS_NOTE =
  'Recuperan también sus espacios de conjuro y los usos de sus rasgos: apúntalo en las fichas si lo llevas a mano.';

export const REST_BUSY = 'Descansando…';

export const REST_LOADING = 'Preparando el descanso…';

export const REST_CANCEL = 'Seguir jugando';

const ERRORS: Readonly<Record<RestError, string>> = {
  invalid_request: 'No se ha entendido la petición. Recarga la página e inténtalo otra vez.',
  campaign_not_found: 'No se encuentra esta partida.',
  forbidden: 'Solo quien lleva el máster puede cerrar el día.',
  combat_running: 'Hay un combate en marcha. Termínalo antes de descansar.',
  invalid_target: 'Alguien de la lista ya no puede descansar. Mira la lista y vuelve a intentarlo.',
  nobody_to_rest: 'No hay nadie en la mesa que pueda descansar.',
  someone_is_dying:
    'Alguien se está muriendo: hay que estabilizar antes, o dejar fuera del descanso.',
  day_moved:
    'El día ya ha cambiado: no se ha hecho nada. Mira cómo ha quedado y vuelve a intentarlo.',
  conflict: 'La mesa ha cambiado mientras tanto. Inténtalo otra vez.',
  rate_limited: 'Demasiadas peticiones seguidas. Espera un momento.',
  unavailable: 'El descanso no está disponible ahora mismo.',
  network: 'No hay conexión. Inténtalo otra vez.',
  unknown: 'No se ha podido. Inténtalo otra vez.',
};

export const restErrorMessage = (error: RestError): string => ERRORS[error];

const points = (amount: number): string => `${amount} PG`;

/** What the rest would do for one character, in a few words. */
export function memberText(member: RestMember): string {
  switch (member.kind) {
    case 'out':
      return 'ha muerto: no participa';
    case 'unreadable':
      return 'no se puede leer su hoja: no participa';
    case 'refused':
      return 'se está muriendo: hay que estabilizar antes, o dejar fuera del descanso';
    case 'wakes':
      return 'se despierta con 1 PG, sin más beneficios';
    case 'rests': {
      const parts: string[] = [];
      const { hitPoints, temporaryHitPoints, exhaustion, dice } = member;
      if (dice !== null) parts.push(`recupera PG según la tirada (${dice})`);
      else if (hitPoints !== null && hitPoints.to > hitPoints.from) {
        parts.push(`recupera ${points(hitPoints.to - hitPoints.from)}`);
      }
      if (temporaryHitPoints !== null && temporaryHitPoints.from > temporaryHitPoints.to) {
        parts.push(`pierde ${points(temporaryHitPoints.from - temporaryHitPoints.to)} temporales`);
      }
      if (exhaustion !== null && exhaustion.from !== exhaustion.to) {
        parts.push(`cansancio ${exhaustion.from} → ${exhaustion.to}`);
      }
      return parts.length === 0 ? 'no necesita nada' : parts.join(', ');
    }
  }
}

/** Who stands in the way of the rest, as it is said above the button, or null when nobody does. */
export function blockedText(chosen: readonly RestMember[]): string | null {
  const names = chosen.filter(({ kind }) => kind === 'refused').map(({ name }) => name);
  return names.length === 0 ? null : `Primero hay que estabilizar a ${names.join(' y a ')}.`;
}

/** What one person got from the rest, as the chat says it. */
export function restedText({ name, hp, exhaustion, wakes }: RestedPerson): string {
  const parts: string[] = [];
  if (wakes) parts.push('se despierta con 1 PG');
  else if (hp !== null) parts.push(`recupera ${points(hp)}`);
  if (exhaustion !== null) parts.push(`cansancio ${exhaustion.from} → ${exhaustion.to}`);
  return `${name} ${parts.length === 0 ? 'descansa' : parts.join(', ')}`;
}

/** The separator of the chat where a day ends: the day that begins. */
export const restSeparator = (day: number): string => dayLabel(day + 1);

/** What the chat says under the separator: the rest of the day that ended, and what each person got from it. */
export const restSummary = (day: number, who: readonly RestedPerson[]): string =>
  [`${REST_KIND} del día ${day}.`, ...who.map((person) => `${restedText(person)}.`)].join(' ');
