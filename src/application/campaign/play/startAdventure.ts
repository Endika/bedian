import { castOfScene } from '../../../domain/campaign/dossier/castOf';
import type { GmGateway } from '../../ai/GmGateway';
import { gmErrorMessage } from '../../ai/gmMessages';
import type { MapSummary } from '../../board/MapRepository';
import type { SessionGateway } from '../../table/SessionGateway';
import { GM_THINKING } from '../../table/turnBanner';
import type { DossierRepository } from '../dossier/DossierRepository';
import { dossierErrorMessage } from '../dossier/dossierMessages';
import type { SceneOutcome } from './bringGroup';
import { type BarPlace, scenePicker } from './sceneBar';
import type { Trip } from './travel';

export const PREPARING_SCENE_MESSAGE = 'Preparando la escena…';
export const NO_FIRST_PLACE_MESSAGE =
  'La aventura aún no tiene un primer lugar con mapa. Dibújalo en «Gestionar la partida» y vuelve.';
const TRIP_NOT_NOTED_MESSAGE =
  'La mesa no ha podido apuntar el comienzo de la aventura. Inténtalo de nuevo.';

export type StartAdventureDeps = {
  dossiers: Pick<DossierRepository, 'load' | 'currentScene'>;
  gm: Pick<GmGateway, 'openStory'>;
  sessions: Pick<SessionGateway, 'start'>;
  /** Takes the table and the party to the place of the trip, as the AI's table does. */
  travel(trip: Trip): Promise<SceneOutcome>;
  /** Told what is being done as each step starts. */
  progress(message: string): void;
};

/** `boardId` is the board the table was taken to, null when this call did not take it anywhere. */
export type StartOutcome =
  { ok: true; boardId: string | null } | { ok: false; message: string; boardId: string | null };

/**
 * Starts the adventure of a table the AI runs: the table and the party go to the first place of the first
 * scene, then the AI tells the opening. A scene already noted as current means the trip is done, so a retry
 * after a failure of the opening goes straight to it; a story already open counts as done. The opening is told
 * inside a session, so its summary has it; a session that cannot be opened does not hold the story back.
 */
export async function startAdventure(
  deps: StartAdventureDeps,
  campaignId: string,
  owned: readonly MapSummary[],
): Promise<StartOutcome> {
  deps.progress(PREPARING_SCENE_MESSAGE);
  let boardId: string | null = null;
  const current = await deps.dossiers.currentScene(campaignId);
  if (!current.ok) return { ok: false, message: dossierErrorMessage(current.error), boardId };
  if (current.value === null) {
    const stored = await deps.dossiers.load(campaignId);
    if (!stored.ok) return { ok: false, message: dossierErrorMessage(stored.error), boardId };
    const dossier = stored.value?.dossier;
    const scene = dossier ? scenePicker(dossier, owned, null)[0] : undefined;
    const first = scene?.places.find((place): place is BarPlace => place.mapId !== null);
    if (!dossier || !scene || !first)
      return { ok: false, message: NO_FIRST_PLACE_MESSAGE, boardId };
    const trip = await deps.travel({
      sceneId: scene.id,
      mapId: first.mapId,
      placeName: first.name,
      encounters: first.encounters,
      people: castOfScene(dossier, scene.id),
    });
    if (!trip.ok) return { ok: false, message: trip.message, boardId };
    boardId = trip.arrival?.boardId ?? null;
    if (!trip.noted) return { ok: false, message: TRIP_NOT_NOTED_MESSAGE, boardId };
  }
  deps.progress(GM_THINKING);
  await deps.sessions.start(campaignId);
  const opened = await deps.gm.openStory(campaignId);
  if (opened.ok || opened.error === 'already_begun') return { ok: true, boardId };
  return { ok: false, message: gmErrorMessage(opened.error, opened.scope), boardId };
}
