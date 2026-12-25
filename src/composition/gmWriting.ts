import { draftCompanion } from '../application/ai/companionDraft';
import { completeDossier } from '../application/ai/dossierCompletion';
import { draftDossier } from '../application/ai/dossierDraft';
import { draftMap } from '../application/ai/mapDraft';
import { summariseSession } from '../application/ai/sessionSummary';
import { draftTown } from '../application/ai/townDraft';
import { mapToJson } from '../application/board/generated/mapJson';
import { companionToJson } from '../application/campaign/companion/companionJson';
import { PEOPLE_PORTRAITS } from '../domain/board/peoplePortraits';
import { createServerBoardStore } from '../infrastructure/supabase/serverBoardStore';
import { createServerRoles } from '../infrastructure/supabase/serverCampaignAccess';
import { createServerPartyLocator } from '../infrastructure/supabase/serverCampaignBoards';
import { createServerCampaignTables } from '../infrastructure/supabase/serverCampaignTable';
import { createServerStoryCast } from '../infrastructure/supabase/serverPlaceSource';
import {
  createServerSessionLines,
  createServerSessionSummaries,
} from '../infrastructure/supabase/serverSessionSummaries';
import { createArrivals } from '../server/ai/arrivals';
import { createCompanionDraftHandler } from '../server/ai/companionDraftHandler';
import { createDossierHandler } from '../server/ai/dossierHandler';
import { createMapDraftHandler } from '../server/ai/mapDraftHandler';
import { createTownDraftHandler } from '../server/ai/townDraftHandler';
import { createSummaryHandler } from '../server/session/summaryHandler';
import type { Spend } from './aiSpend';
import type { GmCompositionDeps } from './GmCompositionDeps';

/** What the model writes away from the game: the dossier of a campaign, its companions, its maps, the people of its places and what happened in a session. */
export function composeWriting(deps: GmCompositionDeps, { writing }: Spend) {
  const { admin } = deps;
  const roles = createServerRoles(admin);
  const tables = createServerCampaignTables(admin);
  const newId = () => crypto.randomUUID();
  const dossierDraft = createDossierHandler({
    ...writing('dossier'),
    roles,
    creatures: deps.creatures,
    tables,
    draft: (model, { dossier, ...input }) =>
      dossier
        ? completeDossier({ model, newId }, { ...input, dossier })
        : draftDossier({ model, newId }, input),
  });
  const companionDraft = createCompanionDraftHandler({
    ...writing('companion_draft'),
    roles,
    tables,
    profiles: deps.profiles,
    cast: createServerStoryCast(admin),
    draft: async (model, input) => {
      const drafted = await draftCompanion({ model, newId }, input);
      return drafted.ok ? { ...drafted, companion: companionToJson(drafted.companion) } : drafted;
    },
  });
  const mapDraft = createMapDraftHandler({
    ...writing('map'),
    roles,
    tables,
    arrivals: createArrivals(createServerPartyLocator(admin), createServerBoardStore(admin)),
    draft: async (model, input) => {
      const drafted = await draftMap({ model, newId }, input);
      return drafted.ok ? { ...drafted, map: mapToJson(drafted.map) } : drafted;
    },
  });
  const townDraft = createTownDraftHandler({
    ...writing('town'),
    roles,
    tables,
    draft: (model, input) => draftTown({ model, newId }, { ...input, portraits: PEOPLE_PORTRAITS }),
  });
  const summary = createSummaryHandler({
    ...writing('summary', deps.summaryText),
    roles,
    store: createServerSessionSummaries(admin),
    lines: createServerSessionLines(admin),
    summarise: (model, input) => summariseSession({ model }, input),
    leaseSeconds: deps.leaseSeconds,
    modelConfigured: deps.modelConfigured,
  });
  return { dossierDraft, companionDraft, mapDraft, townDraft, summary };
}
