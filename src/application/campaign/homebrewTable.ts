import type { HomebrewTable } from '../../domain/mechanics/homebrewAtTable';
import type { Services } from '../services';
import { summaryTitle } from './summary';

export function valueOrThrow<T>(result: { ok: true; value: T } | { ok: false; error: string }): T {
  if (!result.ok) throw new Error(result.error);
  return result.value;
}

/** What the story records about things made there. */
export async function campaignNameOf(
  { campaigns }: Pick<Services, 'campaigns'>,
  campaignId: string,
): Promise<string | null> {
  const found = valueOrThrow(await campaigns.listMine()).find(({ id }) => id === campaignId);
  return found ? summaryTitle(found) : null;
}

export async function loadHomebrewTable(
  { campaigns, homebrew }: Pick<Services, 'campaigns' | 'homebrew'>,
  campaignId: string,
  characterId: string,
): Promise<HomebrewTable> {
  const [settings, rulings] = await Promise.all([
    campaigns.getSettings(campaignId).then(valueOrThrow),
    homebrew.list(campaignId).then(valueOrThrow),
  ]);
  return {
    campaignId,
    humanGm: settings.gmMode !== 'ia',
    rulings: rulings.filter((ruling) => ruling.characterId === characterId),
  };
}
