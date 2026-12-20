// Generated from src/application/rest/restTexts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { EventContent, RestedPerson } from '../gamelog/GameEvent.ts';
import type {
  HitDiceSize,
  HitDiceView,
  RestError,
  RestMember,
  RestMode,
  Spent,
} from './RestGateway.ts';

export const dayLabel = (day: number): string => `Día ${day}`;

export const REST_TITLE = 'Descansar';

/** The label of the button that ends the day. */
export const endDayLabel = (day: number): string => `Terminar el día ${day}`;

const REST_KIND = 'Descanso largo';

const LONG_INTRO =
  'Se cierra el día con un descanso largo: quien descansa recupera los puntos de golpe y los dados de golpe gastados, pierde los puntos de golpe temporales y baja un nivel de cansancio. Con un combate en marcha no se puede.';

const SHORT_INTRO =
  'Un descanso corto dura una hora y no cambia el día. Al terminarlo, quien descansa puede gastar dados de golpe, de uno en uno, y ver cada tirada. Con un combate en marcha no se puede.';

const INTERRUPTED_LONG_INTRO =
  'Interrumpido, el descanso largo vale como uno corto: el día no cambia y quien descansa puede gastar dados de golpe.';

const INTERRUPTED_SHORT_INTRO = 'Un descanso corto interrumpido no da nada.';

/** What the dialog says of the rest it is about to make. */
export function restIntro(kind: RestMode, interrupted: boolean): string {
  if (interrupted) return kind === 'long' ? INTERRUPTED_LONG_INTRO : INTERRUPTED_SHORT_INTRO;
  return kind === 'long' ? LONG_INTRO : SHORT_INTRO;
}

export const KIND_LABELS: Readonly<Record<RestMode, string>> = {
  long: 'Descanso largo: cierra el día',
  short: 'Descanso corto',
};

export const INTERRUPTED_LABEL = 'Los interrumpen';

/** Whether a rest ends the day: only a long one that nothing interrupts does. */
export const endsDay = ({ what, interrupted }: { what: string; interrupted: boolean }): boolean =>
  what === 'long' && !interrupted;

/** The label of the button that makes the rest. */
export function finishLabel(kind: RestMode, interrupted: boolean, day: number): string {
  if (interrupted) return 'Terminar el descanso interrumpido';
  return kind === 'long' ? endDayLabel(day) : 'Terminar el descanso corto';
}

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
  no_short_rest: 'Ya no hay un descanso corto abierto.',
  cannot_spend:
    'No se puede gastar ese dado de golpe: no queda ninguno de ese tipo o el personaje está a 0 PG.',
  day_moved:
    'El día ya ha cambiado: no se ha hecho nada. Mira cómo ha quedado y vuelve a intentarlo.',
  conflict: 'La mesa ha cambiado mientras tanto. Inténtalo otra vez.',
  rate_limited: 'Demasiadas peticiones seguidas. Espera un momento.',
  unavailable: 'El descanso no está disponible ahora mismo.',
  network: 'No hay conexión. Inténtalo otra vez.',
  unknown: 'No se ha podido. Inténtalo otra vez.',
};

export const restErrorMessage = (error: RestError): string => ERRORS[error];

const SPEND_ERRORS: Readonly<Partial<Record<RestError, string>>> = {
  forbidden: 'Solo quien juega a este personaje, o quien lleva el máster, puede gastar sus dados.',
  invalid_target: 'Este personaje no está en el descanso corto.',
};

/** What went wrong when a die could not be spent. */
export const spendErrorMessage = (error: RestError): string =>
  SPEND_ERRORS[error] ?? restErrorMessage(error);

const points = (amount: number): string => `${amount} PG`;

const OUT_TEXT = 'ha muerto: no participa';

const UNREADABLE_TEXT = 'no se puede leer su hoja: no participa';

/** What the rest would do for one character, in a few words. */
export function memberText(member: RestMember): string {
  switch (member.kind) {
    case 'out':
      return OUT_TEXT;
    case 'unreadable':
      return UNREADABLE_TEXT;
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

/** The hit dice of a character, by size: how many are left of how many. */
export const diceText = (dice: readonly HitDiceSize[]): string =>
  dice.map(({ sides, left, total }) => `${left} de ${total} (d${sides})`).join(', ');

/** What a short rest, or a long one that is interrupted, would do for one character, in a few words. */
export function shortMemberText(member: RestMember, givesNothing: boolean): string {
  if (member.kind === 'out') return OUT_TEXT;
  if (member.kind === 'unreadable') return UNREADABLE_TEXT;
  if (!member.short?.starts) return 'está a 0 PG: no puede empezar el descanso';
  if (givesNothing) return 'no recibe nada';
  return member.short.dice.some(({ left }) => left > 0)
    ? `podrá gastar dados de golpe: ${diceText(member.short.dice)}`
    : 'no le quedan dados de golpe que gastar';
}

/** What the rest the dialog is about to make would do for one character, in a few words. */
export const restMemberText = (member: RestMember, kind: RestMode, interrupted: boolean): string =>
  kind === 'long' && !interrupted
    ? memberText(member)
    : shortMemberText(member, kind === 'short' && interrupted);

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

type RestContent = Extract<EventContent, { kind: 'rest' }>;

const spentSummary = ({ name, hp, die }: RestedPerson): string =>
  `${name} gasta un dado de golpe${die === null ? '' : ` (d${die})`}${hp === null ? ': no recupera PG' : ` y recupera ${hp} PG`}.`;

/** What the chat says of a rest: of the day that ended and what each person got, of a short rest, or of a die spent. */
export function restSummary({ what, day, who, interrupted }: RestContent): string {
  if (what === 'spent') return who.map(spentSummary).join(' ');
  const spenders =
    who.length === 0
      ? ''
      : ` Pueden gastar dados de golpe: ${who.map(({ name }) => name).join(', ')}.`;
  if (what === 'short') {
    return interrupted
      ? `Los interrumpen: el descanso corto del día ${day} no da nada.`
      : `Descanso corto del día ${day}.${spenders}`;
  }
  if (interrupted) {
    return `Los interrumpen: el descanso largo del día ${day} cuenta como corto.${spenders}`;
  }
  return [`${REST_KIND} del día ${day}.`, ...who.map((person) => `${restedText(person)}.`)].join(
    ' ',
  );
}

export const HIT_DICE_TITLE = 'Descanso';

/** What a character has of hit dice, by size. */
export const hitDiceText = (dice: readonly HitDiceSize[]): string =>
  `Dados de golpe: ${diceText(dice)}`;

/** What the block says while a short rest is open for the character: whether there is a die to spend. */
export const windowText = (view: HitDiceView): string =>
  view.dice.some(({ roll }) => roll !== null)
    ? 'Descanso corto abierto: los dados de golpe se gastan de uno en uno, viendo cada tirada.'
    : 'Descanso corto abierto, pero no queda ningún dado de golpe que gastar.';

export const spendLabel = (roll: string): string => `Tirar ${roll}`;

export const SPENDING = 'Tirando…';

/** What a die that was spent gave. */
export function spentText({ healed }: Spent): string {
  if (healed === null) return 'Dado gastado.';
  return healed === 0
    ? 'Dado gastado: los PG ya estaban al máximo.'
    : `Dado gastado: se recuperan ${healed} PG.`;
}
