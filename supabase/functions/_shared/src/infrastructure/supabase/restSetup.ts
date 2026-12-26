// Generated from src/infrastructure/supabase/restSetup.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { srdRestFacts } from '../../domain/mechanics/srd/restFacts.ts';
import { srdNeeds } from '../../domain/mechanics/srd/srdNeeds.ts';
import { srdRest } from '../../domain/mechanics/srd/srdRest.ts';
import type { RuleProfiles } from './ruleProfiles.ts';
import { createServerRestStore, type ServerRestApi } from './serverRestStore.ts';

/** The only profile plays by the SRD; one with house rules adds its case here. */
export const restFor = (profileId: string) => (profileId === 'srd-5.2' ? srdRest : null);

export const needsFor = (profileId: string) => (profileId === 'srd-5.2' ? srdNeeds : null);

/** Shared by the `rest` function and the game master's turn. */
export const composeRestStore = (api: ServerRestApi, profiles: RuleProfiles) =>
  createServerRestStore(api, profiles, (profileId) =>
    profileId === 'srd-5.2' ? srdRestFacts : null,
  );
