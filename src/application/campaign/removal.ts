import type { CampaignAccess, CampaignStoreError, CampaignSummary } from './CampaignAccess';
import { campaignErrorMessage } from './messages';
import { summaryTitle } from './summary';

/** What the person can do to a campaign of theirs to take it off their shelf: the gm deletes it, a player leaves it. */
export type RemovalAction = 'delete' | 'leave';

export type Removal = {
  action: RemovalAction;
  /** What the control that opens the question says. */
  buttonLabel: string;
  title: string;
  body: string;
  confirmLabel: string;
  cancelLabel: string;
  /** What is told once it is done. */
  done: string;
};

/** The quick game is the person's own table, made again when they open it: it is not removed from here. */
export function removalOf(
  summary: Pick<CampaignSummary, 'kind' | 'role' | 'title'>,
): Removal | null {
  if (summary.kind === 'sandbox') return null;
  const name = summaryTitle(summary);
  if (summary.role === 'gm') {
    return {
      action: 'delete',
      buttonLabel: 'Borrar la partida',
      title: `¿Borrar «${name}»?`,
      body: 'La partida desaparecerá para todo el mundo, también para las personas invitadas: sus mapas, fichas, tiradas y mensajes se perderán y no se puede deshacer.',
      confirmLabel: 'Borrar la partida',
      cancelLabel: 'Conservarla',
      done: `Has borrado «${name}».`,
    };
  }
  return {
    action: 'leave',
    buttonLabel: 'Salir de la partida',
    title: `¿Salir de «${name}»?`,
    body: 'La partida deja de aparecer en tu lista y tu plaza queda libre. Sigue adelante para las demás personas. Tus personajes se quedan contigo, pero para volver a jugar necesitarás una invitación nueva.',
    confirmLabel: 'Salir de la partida',
    cancelLabel: 'Quedarme',
    done: `Has salido de «${name}». Para volver necesitarás una invitación nueva.`,
  };
}

const FORBIDDEN: Record<RemovalAction, string> = {
  delete: 'Solo quien creó la partida puede borrarla.',
  leave: 'Ya no formas parte de esta partida: no hay nada de lo que salir.',
};

export function removalErrorMessage(action: RemovalAction, error: CampaignStoreError): string {
  return error === 'forbidden' ? FORBIDDEN[action] : campaignErrorMessage(error);
}

/** Asks for the removal and says how it went in words for the person. */
export async function removeCampaign(
  campaigns: CampaignAccess,
  action: RemovalAction,
  campaignId: string,
): Promise<{ ok: true } | { ok: false; message: string }> {
  const result = await (action === 'delete'
    ? campaigns.deleteCampaign(campaignId)
    : campaigns.leaveCampaign(campaignId));
  return result.ok
    ? { ok: true }
    : { ok: false, message: removalErrorMessage(action, result.error) };
}
