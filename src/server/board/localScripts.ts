import type { AmbientScript } from '../../domain/ambient/AmbientScript';
import { hasTownsfolk, scriptOf } from '../../domain/ambient/placeTown';
import type { BoardToken } from '../../domain/board/BoardToken';
import type { Townsfolk } from './ports';

export const scriptsOn = async (
  library: readonly AmbientScript[],
  townsfolk: Pick<Townsfolk, 'ofCampaign'>,
  campaignId: string,
  tokens: readonly BoardToken[],
): Promise<readonly AmbientScript[]> =>
  hasTownsfolk(tokens)
    ? [...library, ...(await townsfolk.ofCampaign(campaignId)).map(scriptOf)]
    : library;
