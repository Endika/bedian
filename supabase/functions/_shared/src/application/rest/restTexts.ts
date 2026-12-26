// Generated from src/application/rest/restTexts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { abilityName } from '../../domain/mechanics/abilityNames.ts';
import type { EventContent, RestedPerson } from '../gamelog/GameEvent.ts';
import { andList } from '../shared/lists.ts';
import { counted } from '../shared/plural.ts';
import type {
  HitDiceSize,
  HitDiceView,
  JourneyPreview,
  NeedsDiner,
  NeedsPreview,
  NeedsView,
  RestError,
  RestMember,
  RestMode,
  Share,
  SleepPreview,
  Spent,
} from './RestGateway.ts';

type RestContent = Extract<EventContent, { kind: 'rest' }>;

export const dayLabel = (day: number): string => `Día ${day}`;

export const REST_TITLE = 'Descansar';

export const endDayLabel = (day: number): string => `Terminar el día ${day}`;

const REST_KIND = 'Descanso largo';

const NIGHT_AWAKE = 'Noche sin dormir';

const LONG_INTRO =
  'Se cierra el día con un descanso largo: quien descansa recupera los puntos de golpe y los dados de golpe gastados, pierde los puntos de golpe temporales y baja un nivel de cansancio. Con un combate en marcha no se puede.';

const SHORT_INTRO =
  'Un descanso corto dura una hora y no cambia el día. Al terminarlo, quien descansa puede gastar dados de golpe, de uno en uno, y ver cada tirada. Con un combate en marcha no se puede.';

const INTERRUPTED_LONG_INTRO =
  'Interrumpido, el descanso largo vale como uno corto: el día no cambia y quien descansa puede gastar dados de golpe.';

const INTERRUPTED_SHORT_INTRO = 'Un descanso corto interrumpido no da nada.';

const SLEEPLESS_INTRO =
  'Una noche sin dormir cierra el día sin descanso: nadie recupera nada. La comida y el agua del día se cuentan si la mesa las cuenta, y quien participa tira una salvación de Constitución contra el cansancio si la mesa la pide. Con un combate en marcha no se puede.';

const JOURNEY_INTRO =
  'Pasan varios días seguidos, cada uno con su noche de descanso largo. Se hace todo de una vez o no se hace nada, y el viaje se para el día antes de que alguien pudiera morir de agotamiento.';

const SLEEPLESS_JOURNEY_INTRO =
  'Pasan varios días seguidos sin dormir: nadie recupera nada, y quien participa tira cada noche una salvación de Constitución contra el cansancio si la mesa la pide. Se hace todo de una vez o no se hace nada, y el viaje se para el día antes de que alguien pudiera morir de agotamiento.';

export function restIntro(kind: RestMode, interrupted: boolean, days: number): string {
  if (interrupted) return kind === 'long' ? INTERRUPTED_LONG_INTRO : INTERRUPTED_SHORT_INTRO;
  if (kind === 'short') return SHORT_INTRO;
  if (days > 1) return kind === 'long' ? JOURNEY_INTRO : SLEEPLESS_JOURNEY_INTRO;
  return kind === 'long' ? LONG_INTRO : SLEEPLESS_INTRO;
}

export type Plan = 'long' | 'short' | 'journey';

export const KIND_LABELS: Readonly<Record<Plan, string>> = {
  long: 'Descanso largo: cierra el día',
  short: 'Descanso corto',
  journey: 'Pasar varios días',
};

export const JOURNEY_DAYS_LABEL = 'Días';

export const JOURNEY_SLEEP_LABEL = 'Descansan cada noche';

export const INTERRUPTED_LABEL = 'Los interrumpen';

export const endsDay = ({ what, interrupted }: { what: string; interrupted: boolean }): boolean =>
  what === 'sleepless' || (what === 'long' && !interrupted);

export function finishLabel(
  kind: RestMode,
  interrupted: boolean,
  day: number,
  days: number,
  stopped = false,
): string {
  if (interrupted) return 'Terminar el descanso interrumpido';
  if (kind === 'short') return 'Terminar el descanso corto';
  if (stopped) return `Pasar ${counted(days, 'día', 'días')}`;
  if (days > 1) return `Pasar ${days} días`;
  return kind === 'long' ? endDayLabel(day) : `Pasar el día ${day} sin dormir`;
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
  would_die:
    'Con este día alguien podría morir de agotamiento. Confírmalo en el diálogo si quieres que ocurra.',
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

export const spendErrorMessage = (error: RestError): string =>
  SPEND_ERRORS[error] ?? restErrorMessage(error);

const points = (amount: number): string => `${amount} PG`;

const OUT_TEXT = 'ha muerto: no participa';

const UNREADABLE_TEXT = 'no se puede leer su hoja: no participa';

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
      return parts.length === 0 ? 'no ha perdido PG' : parts.join(', ');
    }
  }
}

export const diceText = (dice: readonly HitDiceSize[]): string =>
  dice.map(({ sides, left, total }) => `${left} de ${total} (d${sides})`).join(', ');

export function shortMemberText(member: RestMember, givesNothing: boolean): string {
  if (member.kind === 'out') return OUT_TEXT;
  if (member.kind === 'unreadable') return UNREADABLE_TEXT;
  if (!member.short.starts) return 'está a 0 PG: no puede empezar el descanso';
  if (givesNothing) return 'no recibe nada';
  return member.short.dice.some(({ left }) => left > 0)
    ? `podrá gastar dados de golpe: ${diceText(member.short.dice)}`
    : 'no le quedan dados de golpe que gastar';
}

function sleeplessText(member: RestMember): string {
  if (member.kind !== 'rests' && member.kind !== 'wakes') return memberText(member);
  const { exhaustion } = member;
  const tired = exhaustion !== null && exhaustion.from !== exhaustion.to;
  return tired
    ? `no recupera nada, cansancio ${exhaustion.from} → ${exhaustion.to}`
    : 'no recupera nada';
}

export function restMemberText(member: RestMember, kind: RestMode, interrupted: boolean): string {
  if (kind === 'sleepless') return sleeplessText(member);
  return kind === 'long' && !interrupted
    ? memberText(member)
    : shortMemberText(member, kind === 'short' && interrupted);
}

export function blockedText(chosen: readonly RestMember[]): string | null {
  const names = chosen.filter(({ kind }) => kind === 'refused').map(({ name }) => name);
  return names.length === 0
    ? null
    : `Primero hay que estabilizar ${andList(names.map((name) => `a ${name}`))}.`;
}

const FOOD_WORDS: Readonly<Record<Share, string>> = {
  all: 'come lo que necesita',
  half: 'come la mitad o más',
  little: 'come menos de la mitad',
  none: 'no come',
};

const WATER_WORDS: Readonly<Record<Share, string>> = {
  all: 'bebe lo que necesita',
  half: 'bebe la mitad o más',
  little: 'bebe menos de la mitad',
  none: 'no bebe',
};

export const eatenText = (food: Share, water: Share): string =>
  food === 'all' && water === 'all'
    ? 'come y bebe lo que necesita'
    : `${FOOD_WORDS[food]}, ${WATER_WORDS[water]}`;

export const saveAskedText = ({ abilityId, dc }: { abilityId: string; dc: number }): string =>
  `salvación de ${abilityName(abilityId)} (CD ${dc})`;

export function restedText({
  name,
  hp,
  exhaustion,
  wakes,
  food,
  water,
  save,
  sleepSave,
  dies,
}: RestedPerson): string {
  const parts: string[] = [];
  if (wakes) parts.push('se despierta con 1 PG');
  else if (hp !== null) parts.push(`recupera ${points(hp)}`);
  if (exhaustion !== null) parts.push(`cansancio ${exhaustion.from} → ${exhaustion.to}`);
  if (food !== undefined && water !== undefined) parts.push(eatenText(food, water));
  if (save !== undefined) {
    parts.push(
      `salvación de Constitución: ${save.total} contra CD ${save.dc}, ${save.total >= save.dc ? 'la supera' : 'la falla'}`,
    );
  }
  if (sleepSave !== undefined) {
    parts.push(
      `salvación de Constitución por no dormir: ${sleepSave.total} contra CD ${sleepSave.dc}, ${sleepSave.total >= sleepSave.dc ? 'la supera' : 'la falla'}`,
    );
  }
  if (dies) parts.push('muere de agotamiento');
  return `${name} ${parts.length === 0 ? 'descansa' : parts.join(', ')}`;
}

const rationsText = (rations: number): string => counted(rations, 'ración', 'raciones');

export function needsSummary({
  rations,
  foodHere,
  waterNear,
}: NonNullable<RestContent['needs']>): string {
  const parts = [
    foodHere
      ? 'Hay comida en el lugar.'
      : `${rations === 1 ? 'Se gasta' : 'Se gastan'} ${rationsText(rations)}.`,
    waterNear ? 'Hay agua cerca.' : 'No hay agua cerca: se vacían cantimploras.',
  ];
  return parts.join(' ');
}

export const restSeparator = (day: number, days: number): string => dayLabel(day + days);

const spentSummary = ({ name, hp, die }: RestedPerson): string =>
  `${name} gasta un dado de golpe${die === null ? '' : ` (d${die})`}${hp === null ? ': no recupera PG' : ` y recupera ${hp} PG`}.`;

function closingText({ what, day, days = 1 }: RestContent): string {
  if (days === 1) return `${what === 'sleepless' ? NIGHT_AWAKE : REST_KIND} del día ${day}.`;
  const how = what === 'sleepless' ? 'sin dormir' : 'con descanso cada noche';
  return `Viaje de ${days} días ${how}, del día ${day} al ${day + days - 1}.`;
}

export function restSummary(content: RestContent): string {
  const { what, day, who, interrupted, needs } = content;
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
  return [
    closingText(content),
    ...who.map((person) => `${restedText(person)}.`),
    ...(needs === undefined ? [] : [needsSummary(needs)]),
  ].join(' ');
}

export const HIT_DICE_TITLE = 'Descanso';

export const hitDiceText = (dice: readonly HitDiceSize[]): string =>
  `Dados de golpe: ${diceText(dice)}`;

export const windowText = (view: HitDiceView): string =>
  view.dice.some(({ roll }) => roll !== null)
    ? 'Descanso corto abierto: los dados de golpe se gastan de uno en uno, viendo cada tirada.'
    : 'Descanso corto abierto, pero no queda ningún dado de golpe que gastar.';

export const spendLabel = (roll: string): string => `Tirar ${roll}`;

export const SPENDING = 'Tirando…';

export function spentText({ healed }: Spent): string {
  if (healed === null) return 'Dado gastado.';
  return healed === 0
    ? 'Dado gastado: los PG ya estaban al máximo.'
    : `Dado gastado: se recuperan ${healed} PG.`;
}

export const NEEDS_TITLE = 'Comida y agua';

export const NEEDS_OFF_TEXT =
  'Comida y agua: sin contar. Las raciones y las cantimploras no se gastan.';

export const NEEDS_TURN_ON = 'Contar comida y agua';

export const NEEDS_TURN_OFF = 'Dejar de contar';

export const NEEDS_ON_NOTE =
  'Cada persona come una ración al día y, si no hay agua cerca, bebe dos cantimploras llenas. A quien se le acaban las raciones, las toma de quien más lleva entre quienes comparten tablero con ella.';

export const FOOD_HERE_LABEL = 'Hay comida aquí';

export const WATER_NEAR_LABEL = 'Hay agua cerca';

export const NEEDS_CHANGE = 'Cambiar lo que ha comido o bebido cada quien';

export const NEEDS_RESET = 'Dejar como estaba';

export const DEATH_CONFIRM = 'Entiendo que alguien puede morir de agotamiento, y quiero seguir.';

export const SLEEP_TITLE = 'Noches sin dormir';

export const SLEEP_OFF_TEXT =
  'Noches sin dormir: sin salvación. Una noche sin descanso largo no cansa a nadie.';

export const SLEEP_TURN_ON = 'Pedir salvación por no dormir';

export const SLEEP_TURN_OFF = 'Dejar de pedirla';

export const SLEEP_ON_NOTE =
  'Cada noche que se cierra sin descanso largo, quien participa tira una salvación de Constitución contra el cansancio: CD 10 la primera noche seguida y 5 más por cada noche que sigue. Quien la falla gana un nivel de cansancio. Un descanso largo empieza la cuenta de nuevo.';

export const sleepDinerText = (save: { abilityId: string; dc: number }): string =>
  `tira la ${saveAskedText(save)}; si la falla, gana un nivel de cansancio`;

export const SHARE_LABELS: Readonly<Record<Share, string>> = {
  all: 'Todo lo que necesita',
  half: 'La mitad o más',
  little: 'Menos de la mitad',
  none: 'Nada',
};

export const foodLabel = (name: string): string => `Comida de ${name}`;

export const waterLabel = (name: string): string => `Agua de ${name}`;

const lacksOf = ({
  rations,
  waterskins,
}: {
  rations: number;
  waterskins: number;
}): string | null => {
  const lacks = [
    ...(rations > 0 ? [counted(rations, 'ración', 'raciones')] : []),
    ...(waterskins > 0 ? [counted(waterskins, 'cantimplora llena', 'cantimploras llenas')] : []),
  ];
  return lacks.length === 0 ? null : andList(lacks);
};

/** Null when nothing lacks. */
export function missingText(missing: { rations: number; waterskins: number }): string | null {
  const lacks = lacksOf(missing);
  return lacks === null ? null : `Al grupo le faltan ${lacks}.`;
}

/** Null when nothing lacks. */
export function journeyMissingText(missing: {
  rations: number;
  waterskins: number;
  from: number | null;
}): string | null {
  const lacks = lacksOf(missing);
  return lacks === null ? null : `Al grupo le faltan ${lacks} desde el día ${missing.from}.`;
}

export const journeyHeadline = (days: number, from: number): string =>
  days === 0
    ? 'No se cierra ningún día.'
    : `${days === 1 ? 'Se cierra' : 'Se cierran'} ${counted(days, 'día', 'días')}: llegan al día ${from + days}.`;

export function journeyStopText(
  stop: { day: number; characterIds: readonly string[] },
  nameOf: (characterId: string) => string,
): string {
  const names = stop.characterIds.map(nameOf);
  return `El viaje se para el día ${stop.day}: ${andList(names)} ${names.length === 1 ? 'podría' : 'podrían'} morir.`;
}

export type JourneyLine = {
  what: 'stop' | 'rations' | 'missing' | 'tired';
  text: string;
};

/** Only what there is to say, most important first. */
export function journeyLines(
  journey: JourneyPreview,
  nameOf: (characterId: string) => string,
): JourneyLine[] {
  const lines: { what: JourneyLine['what']; text: string | null }[] = [
    { what: 'stop', text: journey.stop === null ? null : journeyStopText(journey.stop, nameOf) },
    { what: 'rations', text: journeyRationsText(journey.rations, nameOf) },
    { what: 'missing', text: journeyMissingText(journey.missing) },
    { what: 'tired', text: tiredText(journey.tired, nameOf) },
  ];
  return lines.flatMap(({ what, text }) => (text === null ? [] : [{ what, text }]));
}

/** Null when none go. */
export function journeyRationsText(
  rations: readonly { fromId: string; count: number }[],
  nameOf: (characterId: string) => string,
): string | null {
  if (rations.length === 0) return null;
  const total = rations.reduce((sum, { count }) => sum + count, 0);
  const whose = rations.map(({ fromId, count }) => `${count} de ${nameOf(fromId)}`);
  return `${total === 1 ? 'Se gasta' : 'Se gastan'} ${counted(total, 'ración', 'raciones')}: ${whose.join(', ')}.`;
}

/** Null when nobody does. */
export function tiredText(
  tired: readonly { characterId: string; exhaustion: number }[],
  nameOf: (characterId: string) => string,
): string | null {
  if (tired.length === 0) return null;
  const whom = tired.map(({ characterId, exhaustion }) => `${nameOf(characterId)} ${exhaustion}`);
  return `Llegan con cansancio: ${whom.join(', ')}.`;
}

export function dinerText(diner: NeedsDiner, nameOf: (characterId: string) => string): string {
  const from = diner.rations.map(({ fromId, count }) =>
    fromId === diner.characterId
      ? counted(count, 'ración propia', 'raciones propias')
      : `${counted(count, 'ración', 'raciones')} de ${nameOf(fromId)}`,
  );
  const drinks =
    diner.waterskins > 0 ? [counted(diner.waterskins, 'cantimplora', 'cantimploras')] : [];
  const where = [...from, ...drinks];
  const eaten = eatenText(diner.food, diner.water);
  const said = where.length === 0 ? eaten : `${eaten} (${where.join(', ')})`;
  return diner.save === null ? said : `${said}; tira la ${saveAskedText(diner.save)}`;
}

/** Null when nothing could. */
export function fateText(fate: NeedsDiner['fate']): string | null {
  if (fate === 'dies') return 'morirá';
  return fate === 'diesIfSaveFails' ? 'morirá si falla la salvación' : null;
}

/** Null when failing changes nothing. */
export const failNote = ({ passed, failed }: NeedsDiner['exhaustion']): string | null =>
  passed === failed ? null : `cansancio ${failed} si falla la salvación`;

/** The sleep preview, when asked, counts hunger and thirst too. */
export function atRisk(needs: NeedsPreview | null, sleep: SleepPreview | null): string[] {
  const diners = sleep?.on ? sleep.diners : needs?.mode === 'count' ? needs.diners : [];
  return diners.filter(({ fate }) => fate !== 'survives').map(({ characterId }) => characterId);
}

/** Stays the same while the risk does, so a confirmation holds only for that risk. */
export function riskOf(
  needs: NeedsPreview | null,
  sleep: SleepPreview | null,
  journey: JourneyPreview | null,
): string {
  if (journey === null) return atRisk(needs, sleep).join(',');
  return journey.stop === null ? '' : `${journey.stop.day}:${journey.stop.characterIds.join(',')}`;
}

const waterskinsText = ({ full, total }: NeedsView['waterskins']): string => {
  if (total === 0) return 'Sin cantimplora';
  if (total === 1) return full === 1 ? 'Cantimplora llena' : 'Cantimplora vacía';
  return `Cantimploras llenas: ${full} de ${total}`;
};

export function needsBlockLines(view: NeedsView): string[] {
  return [
    `Raciones: ${view.rations} · ${waterskinsText(view.waterskins)}`,
    ...(view.daysWithoutFood > 0
      ? [`Llevas ${counted(view.daysWithoutFood, 'día', 'días')} sin comer.`]
      : []),
    ...(view.hungerLevels > 0
      ? ['Parte de tu cansancio es de hambre: no bajará hasta que comas un día entero.']
      : []),
    ...(view.thirstLevels > 0
      ? [
          'Parte de tu cansancio es de sed: no bajará hasta que bebas todo lo que necesitas un día entero.',
        ]
      : []),
  ];
}

export const ASK_TITLE = 'Pedir un descanso';

/** Nobody asks for a night without sleep. */
export type AskedRest = Exclude<RestMode, 'sleepless'>;

export const ASK_LABELS: Readonly<Record<AskedRest, string>> = {
  short: 'Descanso corto',
  long: 'Descanso largo',
};

export const ASK_CANCEL = 'No pedirlo';

export const ASKING = 'Pidiéndolo…';

export const ASKED =
  'Petición enviada en el chat. El descanso solo se hace si el máster lo concede.';

/** The asker's name goes before it. */
export const askMessage = (kind: AskedRest): string =>
  `propone un descanso ${kind === 'long' ? 'largo' : 'corto'}`;
