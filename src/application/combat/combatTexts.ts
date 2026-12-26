import type { CombatEntry, CombatError, CombatView } from './CombatGateway';

export const COMBAT_TITLE = 'Combate';
const UNSEEN_NAME = 'Desconocido';
export const YOU_MARK = '(tú)';
export const INITIATIVE_LABEL = 'Iniciativa';
export const END_TURN = 'Terminar turno';

export const roundText = (round: number): string => `Asalto ${round}`;

/** A slot as it reads in a list: its name, or «Desconocido» for one the viewer does not see, and how many of it there are when more than one. */
export const entryName = ({ label, count }: Pick<CombatEntry, 'label' | 'count'>): string => {
  const name = label ?? UNSEEN_NAME;
  return count > 1 ? `${name} (${count})` : name;
};

/** The slot whose turn it is. */
export const currentEntry = (combat: CombatView): CombatEntry | null =>
  combat.entries.find(({ current }) => current) ?? null;

export const NO_USES_LEFT = 'No quedan usos: vuelven al descansar.';
export const ACTION_FIRST = 'Todavía te queda la acción: gástala antes.';
export const AT_FULL_HEALTH = 'No le falta ningún punto de golpe.';
export const ALREADY_RAGING = 'Ya está en furia.';
export const NO_ACTION_LEFT = 'La acción ya está gastada.';
export const NO_BONUS_LEFT = 'La acción adicional ya está gastada.';

const ERROR_TEXTS: Readonly<Record<CombatError, string>> = {
  invalid_request: 'No se ha entendido la petición. Recarga la página e inténtalo otra vez.',
  campaign_not_found: 'No se encuentra esta partida.',
  forbidden: 'Solo quien lleva el máster puede hacerlo.',
  player_not_found: 'Esa persona ya no está en la mesa.',
  not_your_turn: 'No es tu turno.',
  board_not_found: 'El tablero ya no existe.',
  token_not_found: 'Alguna de las fichas ya no está en el tablero.',
  no_combat: 'No hay ningún combate en marcha.',
  combat_running: 'Ya hay un combate en marcha.',
  not_active_board: 'El combate solo puede empezar en el tablero que está en la mesa.',
  conflict: 'El combate ha cambiado mientras tanto. Inténtalo otra vez.',
  cannot_act: 'Esta criatura no puede actuar ahora.',
  unknown_attack: 'Esta criatura no tiene ese ataque. Mira su hoja y elige otro.',
  target_not_found: 'Ese objetivo ya no está a la vista.',
  invalid_target: 'Ese objetivo no vale: ya está caído, eres tú o no se puede atacar.',
  out_of_range: 'El objetivo queda fuera de alcance.',
  no_line_of_sight: 'Algo se interpone entre las dos criaturas: no hay línea de visión.',
  nothing_left: 'Ya no te queda eso en este turno.',
  not_prone: 'Esta criatura ya está de pie.',
  unknown_feature: 'Esta criatura no tiene ese rasgo.',
  no_uses_left: NO_USES_LEFT,
  action_left: ACTION_FIRST,
  already_active: ALREADY_RAGING,
  at_full_health: AT_FULL_HEALTH,
  not_poisoned: 'Esa criatura no está envenenada.',
  turn_moved:
    'El turno ha pasado mientras tanto: no se ha hecho nada. Mira el combate y vuelve a intentarlo.',
  token_down: 'Alguna de las fichas está caída y no puede combatir.',
  no_foes: 'Hace falta al menos un enemigo en pie para empezar el combate.',
  too_many_groups: 'Hay demasiados grupos distintos de criaturas. Quita alguna ficha.',
  rate_limited: 'Demasiadas peticiones seguidas. Espera un momento.',
  unavailable: 'El combate no está disponible ahora mismo.',
  network: 'No hay conexión. Inténtalo otra vez.',
  unknown: 'No se ha podido. Inténtalo otra vez.',
};

export const combatErrorText = (error: CombatError): string => ERROR_TEXTS[error];

export const START_COMBAT = '¡Combate!';
export const START_TITLE = 'Empezar un combate';
export const START_SUBMIT = 'Empezar el combate';
export const END_TITLE = '¿Terminar el combate?';
export const END_DETAIL = 'Se acaba el orden de iniciativa y la mesa vuelve al juego normal.';
export const END_CONFIRM = 'Sí, terminar el combate';
export const END_KEEP = 'Seguir con el combate';
export const CANCEL = 'Cancelar';
export const SURPRISED = 'Por sorpresa';
export const STARTING = 'Empezando…';
export const ENDING = 'Terminando…';
export const NOT_AS_GM =
  'Ves la mesa como otra persona y no se muestran todas las criaturas. Mira como Máster para elegir quién combate.';

export const GROUP_TITLES = {
  party: 'El grupo',
  inView: 'Enemigos y neutrales a la vista',
  hidden: 'Ocultos o fuera de la vista',
} as const;

export const SIDE_WORDS = { party: 'Grupo', foe: 'Enemigo', neutral: 'Neutral' } as const;

export const TURN_BAR_LABEL = 'Tu turno';
export const ACTING_WITH = 'Actúa con';
/** What the label of a route says when walking it would provoke an attack of opportunity: in words, not in colour alone. */
export const provokeText = (names: readonly string[]): string =>
  `provoca un ataque de oportunidad de ${names.join(', ')}`;

export const HOLD_REACTION = 'Reservar reacción';
export const holdReactionNote = 'No atacará a quien se aleje de su alcance.';

export const ACTION_LABELS = {
  dash: 'Esprintar',
  disengage: 'Destrabarse',
  dodge: 'Esquivar',
  stand: 'Levantarse',
  'second-wind': 'Tomar aliento',
  'action-surge': 'Acción súbita',
  rage: 'Furia',
  'bonus-dash': 'Esprintar (adicional)',
  'bonus-disengage': 'Destrabarse (adicional)',
  'patient-defense': 'Defensa paciente',
  'step-of-the-wind': 'Paso del viento',
  'bardic-inspiration': 'Inspiración bárdica',
  'channel-divinity': 'Canalizar divinidad',
  'wild-shape': 'Forma salvaje',
  'innate-sorcery': 'Hechicería innata',
  'reckless-attack': 'Ataque temerario',
  'lay-on-hands': 'Imponer las manos',
  'cure-poison': 'Quitar veneno',
  'bonus-strike': 'Golpe adicional',
  'flurry-of-blows': 'Ráfaga de golpes',
  'flurry-strike': 'Otro golpe',
  'breath-cone': 'Aliento en cono',
  'breath-line': 'Aliento en línea',
  'draconic-flight': 'Vuelo dracónico',
  stonecunning: 'Afinidad con la piedra',
  'large-form': 'Forma grande',
  'clouds-jaunt': 'Excursión de las nubes',
  'fires-burn': 'Abrasión del fuego',
  'frosts-chill': 'Frío de la escarcha',
  'hills-tumble': 'Caída de las colinas',
  'adrenaline-rush': 'Descarga de adrenalina',
} as const;

export const usesText = (label: string, left: number): string => `${label} (${left})`;

export const ECONOMY_LABELS = {
  action: 'Acción',
  bonus: 'Adicional',
  reaction: 'Reacción',
} as const;

export const NO_MOVEMENT_TO_STAND = 'No queda movimiento para levantarse.';

/** What is left of the movement, told apart from the whole of it. */
export const movementText = (left: string, whole: string): string =>
  left === whole ? `Mueve ${left}` : `Quedan ${left}`;
export const NO_MOVEMENT_LEFT = 'Sin movimiento';
export const spentText = (label: string): string => `${label} gastada`;
export const STILL_MOVES = 'Aún puedes moverte.';

export const PRONE_TEXT = 'Derribado: hay que levantarse antes de echar a andar.';
export const leftInTurnMessage = (left: string): string =>
  `Queda lejos: te quedan ${left} de movimiento en este turno.`;
export const PRONE_PREVIEW = 'Derribado: levántate primero';
export const reachText = (left: string): string => `no te llega, te quedan ${left}`;

export const ATTACK_LABEL = 'Atacar';
export const SHEET_LOADING = 'Leyendo tu hoja de personaje…';
export const SHEET_FAILED = 'No se ha podido leer tu hoja de personaje.';
export const PICK_ATTACK = 'Elige el ataque';
export const pickTarget = (attack: string): string => `Elige el objetivo de «${attack}»`;
export const NOBODY_TO_TOUCH = 'Nadie a tu alcance lo necesita.';
export const AMOUNT_LABEL = 'Puntos de golpe';
export const AMOUNT_HINT = 'Los que falten';
export const NO_TARGETS = 'No hay criaturas a la vista a las que atacar.';
export const AIM_HINT = 'Elige el objetivo: toca una criatura del tablero o usa la lista.';
export const BACK = 'Volver';

export const attacksLeftText = (left: number): string | null => {
  if (left < 1) return null;
  return left === 1 ? 'Queda 1 ataque' : `Quedan ${left} ataques`;
};
export const NOT_A_TARGET = 'Ahí no hay a quién atacar.';
export const ALLY_WORD = 'Mismo bando';
export const allyAsk = (name: string): string =>
  `«${name}» es de tu bando. Vuelve a elegir para atacar de todos modos.`;

export const SAVE_WORD = 'salvación';
export const ATTACK_WITH = 'Atacar con…';
export const SAVE_WITH = 'Salvación…';
export const CUSTOM_ATTACK = 'Ataque a medida…';
export const CUSTOM_SAVE = 'Salvación a medida…';
export const CUSTOM_ATTACK_NAME = 'Ataque a medida';
export const CUSTOM_SAVE_NAME = 'Salvación a medida';
export const STAT_BLOCK_LOADING = 'Leyendo la ficha de la criatura…';
export const STAT_BLOCK_FAILED =
  'No se ha podido leer la ficha de la criatura. Puedes hacerlo a medida.';
export const NO_STAT_BLOCK = 'Esta criatura no tiene ficha de monstruo: hazlo a medida.';
export const NO_ENTRIES = 'Su ficha no trae ninguno: hazlo a medida.';
export const PICK_TARGETS = 'Elige quién hace la salvación';
export const ASK_SAVE = 'Pedir salvación';
export const NO_TARGET_TICKED = 'Marca al menos a una criatura.';
export const TOO_MANY_TARGETS = 'Como mucho 20 criaturas a la vez.';
export const BAD_BONUS = 'El bonificador es un número entero, de -100 a 100.';
export const BAD_DAMAGE = 'El daño son dados como 2d6+3, o un número.';
export const BAD_DC = 'La CD es un número entero, de 0 a 100.';
export const NO_ABILITY = 'Elige la característica de la salvación.';
export const NO_DAMAGE_TYPE = 'Elige el tipo de daño.';
export const FIELD_LABELS = {
  bonus: 'Bonificador al ataque',
  damage: 'Daño (dados como 2d6+3, o un número)',
  damageType: 'Tipo de daño',
  range: 'Alcance',
  melee: 'Cuerpo a cuerpo',
  ranged: 'A distancia',
  ability: 'Característica',
  dc: 'CD',
  half: 'Mitad del daño si la supera',
  condition: 'Condición si falla',
  noCondition: 'Ninguna',
  choose: 'Elige…',
  next: 'Elegir objetivo',
} as const;
