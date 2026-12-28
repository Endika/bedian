import type { CampaignBoards } from '../board/gateway/boards';
import type { MapRepository } from '../board/MapRepository';
import { plural } from '../shared/plural';
import type { CampaignAccess } from './CampaignAccess';
import type { DossierRepository } from './dossier/DossierRepository';
import { summaryTitle } from './summary';

export type CampaignMapsDeps = {
  campaigns: Pick<CampaignAccess, 'listMine'>;
  dossiers: Pick<DossierRepository, 'load'>;
  board: Pick<CampaignBoards, 'listBoards'>;
  maps: Pick<MapRepository, 'outline'>;
};

export type CampaignMaps = {
  /** Only this campaign uses them. */
  own: readonly { id: string; name: string }[];
  /** Other campaigns of the person use them too. */
  shared: readonly { id: string; name: string; titles: readonly string[] }[];
};

export const CHECKING_CAMPAIGN_MAPS_MESSAGE = 'Mirando qué mapas tiene en tu biblioteca…';
export const CAMPAIGN_MAPS_UNKNOWN_MESSAGE =
  'No se ha podido comprobar qué mapas son solo de esta partida: se quedarán todos en tu biblioteca.';

const list = new Intl.ListFormat('es');
const quoted = (names: readonly string[]): string => list.format(names.map((name) => `«${name}»`));

/** The maps its places link to or its boards were made from; null when that cannot be read. */
async function mapsIn(
  { dossiers, board }: CampaignMapsDeps,
  campaignId: string,
): Promise<ReadonlySet<string | null | undefined> | null> {
  const [stored, boards] = await Promise.all([
    dossiers.load(campaignId),
    board.listBoards(campaignId),
  ]);
  if (!stored.ok || !boards.ok || stored.value?.dossier === null) return null;
  const ids = new Set<string | null | undefined>(
    boards.value.map(({ sourceMapId }) => sourceMapId),
  );
  stored.value?.dossier.places.forEach(({ mapId }) => {
    ids.add(mapId);
  });
  return ids;
}

/** Null when any campaign of the person cannot be read, as a map in it could be lost. */
export async function mapsOfCampaign(
  deps: CampaignMapsDeps,
  campaignId: string,
): Promise<CampaignMaps | null> {
  const [mine, library] = await Promise.all([deps.campaigns.listMine(), deps.maps.outline()]);
  if (!mine.ok || !library.ok) return null;
  const run = mine.value.filter(({ role }) => role === 'gm');
  const used = await Promise.all(
    run.map(async (campaign) => ({ campaign, ids: await mapsIn(deps, campaign.id) })),
  );
  const known = used.flatMap(({ campaign, ids }) => (ids ? [{ campaign, ids }] : []));
  if (known.length < used.length) return null;
  const usersOf = (mapId: string) =>
    known.filter(({ ids }) => ids.has(mapId)).map(({ campaign }) => campaign);
  const found = library.value.maps
    .map(({ id, name }) => ({ id, name, users: usersOf(id) }))
    .filter(({ users }) => users.some(({ id }) => id === campaignId));
  return {
    own: found.filter(({ users }) => users.length === 1).map(({ id, name }) => ({ id, name })),
    shared: found
      .filter(({ users }) => users.length > 1)
      .map(({ id, name, users }) => ({
        id,
        name,
        titles: users.filter((user) => user.id !== campaignId).map(summaryTitle),
      })),
  };
}

export const deleteMapsLabel = ({ own }: CampaignMaps): string =>
  `Borrar también ${plural(own.length, 'su mapa', `sus ${own.length} mapas`)} de tu biblioteca: ${quoted(own.map(({ name }) => name))}`;

export const sharedMapMessage = ({
  name,
  titles,
}: Pick<CampaignMaps['shared'][number], 'name' | 'titles'>): string =>
  `«${name}» se conserva: también está en ${quoted(titles)}.`;

/** What to add once the campaign is gone; empty when every map went. */
export async function deleteMaps(
  maps: Pick<MapRepository, 'delete'>,
  own: CampaignMaps['own'],
): Promise<string> {
  const left: string[] = [];
  for (const { id, name } of own) {
    const deleted = await maps.delete(id);
    if (!deleted.ok) left.push(name);
  }
  return left.length === 0
    ? ''
    : ` En tu biblioteca ${plural(left.length, 'queda', 'quedan')} ${quoted(left)}: no se ha podido borrar.`;
}
