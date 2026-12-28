import { plural } from '../../shared/plural';
import type { CampaignAccess } from '../CampaignAccess';
import { summaryTitle } from '../summary';
import type { DossierRepository } from './DossierRepository';

export const CHECKING_MAP_USE_MESSAGE = 'Mirando si alguna campaña lo usa…';
export const MAP_USE_UNKNOWN_MESSAGE =
  'No se ha podido comprobar si alguna de tus campañas lo usa.';

const list = new Intl.ListFormat('es');

/** What to know before deleting a map; null when no campaign the person runs links to it. */
export async function mapUseNote(
  campaigns: Pick<CampaignAccess, 'listMine'>,
  dossiers: Pick<DossierRepository, 'load'>,
  mapId: string,
): Promise<string | null> {
  const mine = await campaigns.listMine();
  if (!mine.ok) return MAP_USE_UNKNOWN_MESSAGE;
  const run = mine.value.filter(({ role }) => role === 'gm');
  const stored = await Promise.all(
    run.map(async (campaign) => ({ campaign, reply: await dossiers.load(campaign.id) })),
  );
  const uses = stored.flatMap(({ campaign, reply }) => {
    const places = reply.ok ? reply.value?.dossier?.places : null;
    const count = places?.filter((place) => place.mapId === mapId).length ?? 0;
    return count === 0
      ? []
      : [`«${summaryTitle(campaign)}» (${count} ${plural(count, 'lugar', 'lugares')})`];
  });
  if (uses.length > 0) {
    return `Lo ${plural(uses.length, 'usa', 'usan')} ${list.format(uses)}. Los tableros ya creados se conservan; los lugares sin visitar se quedarán sin mapa.`;
  }
  return stored.every(({ reply }) => reply.ok && reply.value?.dossier !== null)
    ? null
    : MAP_USE_UNKNOWN_MESSAGE;
}
