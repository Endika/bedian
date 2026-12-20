// Generated from src/infrastructure/supabase/restSetup.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { srdRestFacts } from '../../domain/mechanics/srd/restFacts.ts';
import { srdNeeds } from '../../domain/mechanics/srd/srdNeeds.ts';
import { srdRest } from '../../domain/mechanics/srd/srdRest.ts';
import { createServerRestStore, type ServerRestApi } from './serverRestStore.ts';
import type { RuleProfiles } from './serverSceneSource.ts';

/** How a rule profile lets a creature rest: the only profile there is plays by the SRD, and a profile with house rules adds its case here. */
export const restFor = (profileId: string) => (profileId === 'srd-5.2' ? srdRest : null);

/** What a rule profile says a creature needs to eat and drink each day. */
export const needsFor = (profileId: string) => (profileId === 'srd-5.2' ? srdNeeds : null);

/** The rest store, wired the same way wherever a table rests: the `rest` function and the game master's turn. */
export const composeRestStore = (api: ServerRestApi, profiles: RuleProfiles) =>
  createServerRestStore(api, profiles, (profileId) =>
    profileId === 'srd-5.2' ? srdRestFacts : null,
  );
