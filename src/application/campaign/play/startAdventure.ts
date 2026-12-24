import { castOfScene } from '../../../domain/campaign/dossier/castOf';
import type { Dossier, DossierPlace } from '../../../domain/campaign/dossier/Dossier';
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
  'La aventura aún no tiene un primer lugar: elige el de la primera escena en el dosier y vuelve.';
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

/**
 * `boardId` is the board the table was taken to, null when this call did not take it anywhere. `mapless` is the
 * first place of the adventure when it has no map to go to.
 */
export type StartOutcome =
  | { ok: true; boardId: string | null }
  | { ok: false; message: string; boardId: string | null; mapless?: DossierPlace };

/** The trip to the first place of the first scene, or null when that scene has no place with a map. */
function firstTrip(dossier: Dossier, owned: readonly MapSummary[]): Trip | null {
  const [scene] = scenePicker(dossier, owned, null);
  const place = scene?.places.find((one): one is BarPlace => one.mapId !== null);
  return scene && place
    ? {
        sceneId: scene.id,
        mapId: place.mapId,
        placeName: place.name,
        encounters: place.encounters,
        people: castOfScene(dossier, scene.id),
      }
    : null;
}

/** The place the first scene begins at. */
const firstPlace = ({ scenes, places }: Dossier): DossierPlace | undefined =>
  places.find(({ id }) => id === scenes[0]?.placeIds[0]);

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
    const first = dossier ? firstTrip(dossier, owned) : null;
    if (!first) {
      const mapless = dossier && firstPlace(dossier);
      return { ok: false, message: NO_FIRST_PLACE_MESSAGE, boardId, ...(mapless && { mapless }) };
    }
    const trip = await deps.travel(first);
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
