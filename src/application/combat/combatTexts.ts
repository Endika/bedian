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
export const END_COMBAT = 'Fin del combate';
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
