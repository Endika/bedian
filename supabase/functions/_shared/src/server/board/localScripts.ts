// Generated from src/server/board/localScripts.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { AmbientScript } from '../../domain/ambient/AmbientScript.ts';
import { hasTownsfolk, scriptOf } from '../../domain/ambient/placeTown.ts';
import type { BoardToken } from '../../domain/board/BoardToken.ts';
import type { Townsfolk } from './ports.ts';

/** What everybody on a board does: the scripts of the library and, when people of the campaign stand there, theirs. */
export const scriptsOn = async (
  library: readonly AmbientScript[],
  townsfolk: Pick<Townsfolk, 'ofCampaign'>,
  campaignId: string,
  tokens: readonly BoardToken[],
): Promise<readonly AmbientScript[]> =>
  hasTownsfolk(tokens)
    ? [...library, ...(await townsfolk.ofCampaign(campaignId)).map(scriptOf)]
    : library;
