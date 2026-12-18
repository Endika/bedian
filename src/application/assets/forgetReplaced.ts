import type { BoardGateway } from '../board/BoardGateway';
import type { MapRepository } from '../board/MapRepository';
import type { CampaignAccess } from '../campaign/CampaignAccess';
import type { CharacterRepository } from '../character/CharacterRepository';
import type { AssetGateway } from './AssetGateway';

type Tidier = Pick<AssetGateway, 'tidy'>;

/**
 * A map library that tells the server which background it has just dropped, because the map was deleted or got
 * another one. Best effort: whether the server forgets it never changes the answer, and the sweep that runs at
 * the next upload is the safety net.
 */
export function forgettingDroppedBackgrounds(maps: MapRepository, assets: Tidier): MapRepository {
  const backgroundOf = async (id: string): Promise<string | null> => {
    const found = await maps.get(id);
    return (found.ok && found.value?.map.background?.assetId) || null;
  };
  return {
    ...maps,
    async update(draft, expectedUpdatedAt) {
      const before = await backgroundOf(draft.id);
      const saved = await maps.update(draft, expectedUpdatedAt);
      if (saved.ok && before && before !== draft.map.background?.assetId) {
        await assets.tidy([before]);
      }
      return saved;
    },
    async delete(id) {
      const before = await backgroundOf(id);
      const deleted = await maps.delete(id);
      if (deleted.ok && before) await assets.tidy([before]);
      return deleted;
    },
  };
}

/** The same for portraits: the one a character had is dropped when it gets another or none, or when the character is deleted. */
export function forgettingDroppedPortraits(
  characters: CharacterRepository,
  assets: Tidier,
): CharacterRepository {
  return {
    ...characters,
    async setPortrait(id, assetId) {
      const before = await characters.portrait(id);
      const given = await characters.setPortrait(id, assetId);
      const dropped = before.ok ? before.value : null;
      if (given.ok && dropped && dropped !== assetId) await assets.tidy([dropped]);
      return given;
    },
    async delete(id) {
      const before = await characters.portrait(id);
      const deleted = await characters.delete(id);
      if (deleted.ok && before.ok && before.value) await assets.tidy([before.value]);
      return deleted;
    },
  };
}

/** A campaign that, once deleted, lets the server forget the backgrounds of its boards that nothing else uses. */
export function forgettingDeletedCampaignBackgrounds(
  campaigns: CampaignAccess,
  boards: Pick<BoardGateway, 'listBoards'>,
  assets: Tidier,
): CampaignAccess {
  return {
    ...campaigns,
    async deleteCampaign(campaignId) {
      const listed = await boards.listBoards(campaignId);
      const deleted = await campaigns.deleteCampaign(campaignId);
      if (deleted.ok && listed.ok) {
        const backgrounds = new Set(
          listed.value.flatMap((board) =>
            board.backgroundAssetId ? [board.backgroundAssetId] : [],
          ),
        );
        if (backgrounds.size > 0) await assets.tidy([...backgrounds]);
      }
      return deleted;
    },
  };
}
