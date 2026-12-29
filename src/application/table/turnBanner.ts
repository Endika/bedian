import type { Seat } from '../campaign/CampaignSeats';
import { principalOf } from '../campaign/seats';
import type { CombatEntry, CombatView } from '../combat/CombatGateway';
import { currentEntry, entryName, roundText } from '../combat/combatTexts';
import { GM_DOING_TEXT } from './gmDoingText';
import { MAX_ATTEMPTS, type TurnState, waitsForAi } from './TurnState';

export type Banner = {
  text: string;
  detail: string | null;
  action: 'retry' | 'end-answer' | 'end-turn' | null;
};

export type TurnViewer = { isGm: boolean };

export const UNAVAILABLE_TEXT = 'La IA no está disponible aquí';

const banner = (
  text: string,
  detail: string | null = null,
  action: Banner['action'] = null,
): Banner => ({
  text,
  detail,
  action,
});

const FAILED = 'El máster no ha podido responder. Vuestras acciones siguen guardadas.';
const NO_BOARD =
  'El máster no puede seguir sin un tablero. Quien dirige tiene que llevar al grupo a uno.';
const NOT_ANSWERED = 'El máster no ha podido responder: escríbelo otra vez si hace falta.';
export const GM_THINKING = 'El máster está pensando…';
const SESSION_CLOSED = 'La sesión está cerrada. Para seguir jugando, escribid en el chat.';
const COMPANIONS_THINKING = 'Los compañeros están pensando su turno…';

const companionName = (state: TurnState, seats: readonly Pick<Seat, 'id' | 'characters'>[]) => {
  const seat = seats.find(({ id }) => id === state.actingSeatId);
  return seat ? (principalOf(seat)?.name ?? null) : null;
};

type Fight = { round: string; current: CombatEntry };

const fightOf = (combat: CombatView | null): Fight | null => {
  if (combat === null) return null;
  const current = currentEntry(combat);
  return current && { round: roundText(combat.round), current };
};

const inRound = (fight: Fight | null, text: string): string =>
  fight === null ? text : `${fight.round} · ${text}`;

const turnOfSlot = (
  { round, current }: Fight,
  viewer: TurnViewer,
  detail: string | null = null,
): Banner => {
  const text = current.mine ? `Te toca, ${entryName(current)}` : `Turno de ${entryName(current)}`;
  return banner(`${round} · ${text}`, detail, current.mine || viewer.isGm ? 'end-turn' : null);
};

/**
 * Ended by hand whatever became of the AI: players', the game master's own, and for the game master
 * those of an absent AI.
 */
function handTurn(
  state: TurnState,
  viewer: TurnViewer,
  aiAvailable: boolean,
  fight: Fight,
): Banner | null {
  if (state.phase === 'players') {
    return turnOfSlot(fight, viewer, state.lastError === null ? null : NOT_ANSWERED);
  }
  if (!viewer.isGm) return null;
  if (waitsForAi(state)) {
    return aiAvailable ? null : turnOfSlot(fight, viewer, UNAVAILABLE_TEXT);
  }
  return state.gmStep === 'person' && fight.current.controller !== 'player'
    ? turnOfSlot(fight, viewer)
    : null;
}

export type Waiting = { text: string; step: string | null };

/** Null when it waits for nobody and may write. */
export const aiThinking = (state: TurnState, aiRuns: boolean): Waiting | null => {
  if (!aiRuns || !waitsForAi(state)) return null;
  if (state.phase === 'companions') return { text: COMPANIONS_THINKING, step: null };
  if (state.progress === null) return { text: GM_THINKING, step: null };
  const { doing, step, maxSteps } = state.progress;
  return { text: `El máster está ${GM_DOING_TEXT[doing]}…`, step: `paso ${step} de ${maxSteps}` };
};

/**
 * `aiAvailable` false: no model is wired, AI turns are never asked for. A combat adds round and
 * turn as seen. With the session `closed` nobody is asked to act.
 */
export function turnBanner(
  state: TurnState,
  viewer: TurnViewer,
  seats: readonly Pick<Seat, 'id' | 'characters'>[],
  aiAvailable: boolean,
  combat: CombatView | null = null,
  closed = false,
): Banner {
  const fight = fightOf(combat);
  const byHand =
    fight && handTurn(state, viewer, aiAvailable && state.lastError !== 'not_configured', fight);
  if (byHand) return byHand;
  if (state.lastError === 'not_configured') {
    return banner(UNAVAILABLE_TEXT);
  }
  if (!aiAvailable && (state.phase === 'players' || waitsForAi(state))) {
    return banner(UNAVAILABLE_TEXT);
  }
  switch (state.phase) {
    case 'players':
      if (state.lastError !== null) {
        return banner(state.lastError === 'no_board' ? NO_BOARD : FAILED, null, 'retry');
      }
      return banner(closed ? SESSION_CLOSED : 'Os toca: ¿qué hacéis?');
    case 'companions': {
      const name = companionName(state, seats);
      return banner(
        inRound(fight, name === null ? COMPANIONS_THINKING : `${name} está pensando su turno…`),
      );
    }
    case 'gm':
      if (state.gmStep === 'review') {
        return banner(
          inRound(fight, viewer.isGm ? 'Revisa la propuesta del copiloto' : GM_THINKING),
        );
      }
      if (state.gmStep === 'person') {
        return viewer.isGm
          ? banner(inRound(fight, 'Te toca responder'), null, 'end-answer')
          : banner(
              inRound(
                fight,
                fight?.current.label
                  ? `El máster juega el turno de ${entryName(fight.current)}`
                  : 'El máster está respondiendo…',
              ),
            );
      }
      return banner(
        inRound(
          fight,
          fight?.current.label
            ? `El máster está pensando el turno de ${entryName(fight.current)}`
            : GM_THINKING,
        ),
        state.attempts > 0 ? `Reintentando (${state.attempts + 1} de ${MAX_ATTEMPTS})…` : null,
      );
  }
}
