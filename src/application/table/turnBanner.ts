import type { Seat } from '../campaign/CampaignSeats';
import { principalOf } from '../campaign/seats';
import { MAX_ATTEMPTS, type TurnState, waitsForAi } from './TurnState';

/** What the banner above the chat says, and the one thing the viewer may do about it. */
export type Banner = {
  text: string;
  /** What comes after the text, such as the attempt that is under way. */
  detail: string | null;
  action: 'retry' | 'end-answer' | null;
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

const GM_THINKING = 'El máster está pensando…';
const COMPANIONS_THINKING = 'Los compañeros están pensando su turno…';

const companionName = (state: TurnState, seats: readonly Pick<Seat, 'id' | 'characters'>[]) => {
  const seat = seats.find(({ id }) => id === state.actingSeatId);
  return seat ? (principalOf(seat)?.name ?? null) : null;
};

/**
 * What the table is told about the round. `aiAvailable` is false once the server has said that no
 * model is wired here: the AI's turns are then never asked for, and the banner says so.
 */
export function turnBanner(
  state: TurnState,
  viewer: TurnViewer,
  seats: readonly Pick<Seat, 'id' | 'characters'>[],
  aiAvailable: boolean,
): Banner {
  if (state.lastError === 'not_configured') {
    return banner(UNAVAILABLE_TEXT);
  }
  if (!aiAvailable && (state.phase === 'players' || waitsForAi(state))) {
    return banner(UNAVAILABLE_TEXT);
  }
  switch (state.phase) {
    case 'players':
      return state.lastError === null
        ? banner('Os toca: ¿qué hacéis?')
        : banner(
            'El máster no ha podido responder. Vuestras acciones siguen guardadas.',
            null,
            'retry',
          );
    case 'companions': {
      const name = companionName(state, seats);
      return banner(name === null ? COMPANIONS_THINKING : `${name} está pensando su turno…`);
    }
    case 'gm':
      if (state.gmStep === 'review') {
        return banner(viewer.isGm ? 'Revisa la propuesta del copiloto' : GM_THINKING);
      }
      if (state.gmStep === 'person') {
        return viewer.isGm
          ? banner('Te toca responder', null, 'end-answer')
          : banner('El máster está respondiendo…');
      }
      return banner(
        GM_THINKING,
        state.attempts > 0 ? `Reintentando (${state.attempts + 1} de ${MAX_ATTEMPTS})…` : null,
      );
  }
}
