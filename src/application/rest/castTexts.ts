import type { CastError, RestError } from './RestGateway';
import { restErrorMessage } from './restTexts';

/** What the person reads once the spell is cast. */
export const castText = (spell: string): string => `Has lanzado ${spell}.`;

export const CAST_AFTER_SAVING = 'Guarda los cambios de la ficha para poder lanzar conjuros.';

const ERRORS: Readonly<
  Record<Exclude<CastError, RestError>, string> & Partial<Record<RestError, string>>
> = {
  forbidden: 'Solo quien juega a este personaje puede lanzar sus conjuros.',
  invalid_target: 'Este personaje no juega en esta mesa.',
  cast_by_ai: 'En esta mesa lleva el máster la IA: di en el chat qué conjuro lanzas.',
  spell_not_ready: 'Este conjuro no está preparado.',
  no_slot_needed: 'Este truco no gasta nada: basta con decir que lo lanzas.',
  no_slots_left: 'No quedan espacios de ese nivel.',
  armor_blocks: 'Con esta armadura no puedes lanzar conjuros.',
  conflict: 'La ficha ha cambiado mientras tanto. Inténtalo otra vez.',
  unavailable: 'Ahora mismo no se puede lanzar desde la ficha.',
};

/** Why a spell could not be cast. */
export const castErrorMessage = (error: CastError): string =>
  ERRORS[error] ?? restErrorMessage(error as RestError);
