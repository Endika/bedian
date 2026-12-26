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
  travel(trip: Trip): Promise<SceneOutcome>;
  progress(message: string): void;
};

/**
 * `boardId` null when this call took the table nowhere; `mapless` is the first place when it has no
 * map.
 */
export type StartOutcome =
  | { ok: true; boardId: string | null }
  | { ok: false; message: string; boardId: string | null; mapless?: DossierPlace };

/** Null when the first scene has no place with a map. */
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

const firstPlace = ({ scenes, places }: Dossier): DossierPlace | undefined =>
  places.find(({ id }) => id === scenes[0]?.placeIds[0]);

/**
 * A scene already noted means the trip is done, so a retry goes straight to the opening; an open
 * story counts as done. Told inside a session so its summary has it; failing to open one holds
 * nothing.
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
