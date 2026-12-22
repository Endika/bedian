import { NETWORK_MESSAGE, UNKNOWN_MESSAGE } from '../auth/messages';
import type { SeatError } from './CampaignSeats';

const MESSAGES: Record<SeatError, string> = {
  forbidden: 'Solo quien dirige la mesa puede hacerlo.',
  invalid: 'Ese personaje ya no juega en esta mesa.',
  too_many: 'Ya tiene demasiadas cosas por coger. Que coja o rechace alguna y vuelve a intentarlo.',
  invalid_invitation: UNKNOWN_MESSAGE,
  own_campaign: UNKNOWN_MESSAGE,
  network: NETWORK_MESSAGE,
  unknown: UNKNOWN_MESSAGE,
};

/** Why a homebrew item could not be decided on or given. */
export const homebrewErrorMessage = (error: SeatError): string => MESSAGES[error];
