import type { GmGateway } from '../application/ai/GmGateway';
import {
  forgettingDeletedBoardBackground,
  forgettingDeletedCampaignBackgrounds,
  forgettingDroppedBackgrounds,
  forgettingDroppedPortraits,
} from '../application/assets/forgetReplaced';
import type { CampaignWriter } from '../application/campaign/dossier/CampaignWriter';
import { createEffectSettings } from '../application/effects/effectSettings';
import { createRecorder } from '../application/feedback/recorder';
import { appUrl, recoveryUrl } from '../application/navigation/paths';
import type { Services } from '../application/services';
import { standardMechanics } from '../domain/mechanics/MechanicsRegistry';
import { SRD_MECHANICS_ID } from '../domain/mechanics/mechanicsIds';
import { createContentAmbientLibrary } from '../infrastructure/ambient/contentAmbientLibrary';
import { createContentIllustrations } from '../infrastructure/assets/contentIllustrations';
import { browserAudio } from '../infrastructure/audio/browserAudio';
import { createWebAudioPlayer } from '../infrastructure/audio/webAudioPlayer';
import { createCryptoRandom } from '../infrastructure/character/cryptoRandom';
import { createSrdProfileSource } from '../infrastructure/character/srdProfileSource';
import { createSrdCompendium } from '../infrastructure/compendium/srdCompendium';
import { fetchPut } from '../infrastructure/http/putObject';
import { browserCutter } from '../infrastructure/image/canvasCutter';
import { browserEncoder } from '../infrastructure/image/canvasEncoder';
import { createSupabaseApis } from '../infrastructure/supabase/client';
import { createSupabaseAccount } from '../infrastructure/supabase/supabaseAccount';
import { createSupabaseAssets } from '../infrastructure/supabase/supabaseAssets';
import { createSupabaseAuth } from '../infrastructure/supabase/supabaseAuth';
import { createSupabaseBoard } from '../infrastructure/supabase/supabaseBoard';
import { createSupabaseCampaigns } from '../infrastructure/supabase/supabaseCampaigns';
import { createSupabaseCampaignWriter } from '../infrastructure/supabase/supabaseCampaignWriter';
import { createSupabaseCharacters } from '../infrastructure/supabase/supabaseCharacters';
import { createSupabaseCombat } from '../infrastructure/supabase/supabaseCombat';
import { createSupabaseCompanionWriter } from '../infrastructure/supabase/supabaseCompanionWriter';
import { createSupabaseCopilot } from '../infrastructure/supabase/supabaseCopilot';
import { createSupabaseDice } from '../infrastructure/supabase/supabaseDice';
import { createSupabaseDossiers } from '../infrastructure/supabase/supabaseDossiers';
import { createSupabaseEnding } from '../infrastructure/supabase/supabaseEnding';
import { createSupabaseFeedback } from '../infrastructure/supabase/supabaseFeedback';
import { createSupabaseGameLog } from '../infrastructure/supabase/supabaseGameLog';
import { createSupabaseGm, type SupabaseGmApi } from '../infrastructure/supabase/supabaseGm';
import { createSupabaseHomebrew } from '../infrastructure/supabase/supabaseHomebrew';
import { createSupabaseMaps } from '../infrastructure/supabase/supabaseMaps';
import { createSupabaseRest } from '../infrastructure/supabase/supabaseRest';
import { createSupabaseSeats } from '../infrastructure/supabase/supabaseSeats';
import { createSupabaseSessions } from '../infrastructure/supabase/supabaseSessions';
import { createSupabaseTableEvents } from '../infrastructure/supabase/supabaseTableEvents';
import { createSupabaseTowns } from '../infrastructure/supabase/supabaseTowns';
import { createSupabaseTurn } from '../infrastructure/supabase/supabaseTurn';
import {
  createUnconfiguredAccount,
  createUnconfiguredAssets,
  createUnconfiguredAuth,
  createUnconfiguredBoard,
  createUnconfiguredCampaigns,
  createUnconfiguredCharacters,
  createUnconfiguredCombat,
  createUnconfiguredCompanions,
  createUnconfiguredCopilot,
  createUnconfiguredDice,
  createUnconfiguredDossiers,
  createUnconfiguredEnding,
  createUnconfiguredFeedback,
  createUnconfiguredGameLog,
  createUnconfiguredGm,
  createUnconfiguredHomebrew,
  createUnconfiguredMaps,
  createUnconfiguredRest,
  createUnconfiguredSeats,
  createUnconfiguredSessions,
  createUnconfiguredTableEvents,
  createUnconfiguredTowns,
  createUnconfiguredTurn,
  createUnconfiguredWriter,
} from '../infrastructure/unconfigured';

export type ServiceEnv = {
  VITE_SUPABASE_URL?: string | undefined;
  VITE_SUPABASE_ANON_KEY?: string | undefined;
  VITE_GOOGLE_AUTH?: string | undefined;
};

/** Builds the game master and the dossier writer from the way to read the JWT of the person signed in; for the dev bridge only. */
export type BridgeOverride = (accessToken: () => Promise<string | null>) => {
  gm: GmGateway;
  writer: CampaignWriter;
  /** The `gm` function as the bridge answers it: the companions are drafted through it and saved in the database. */
  functions: SupabaseGmApi['functions'];
};

export function createServices(env: ServiceEnv, origin: string, bridge?: BridgeOverride): Services {
  const compendium = createSrdCompendium();
  const illustrations = createContentIllustrations();
  const ambient = createContentAmbientLibrary();
  const profiles = createSrdProfileSource();
  const random = createCryptoRandom();
  const sound = createWebAudioPlayer(browserAudio());
  const effectSettings = createEffectSettings(() => window.localStorage);
  const { movement, combat: combatRules } = standardMechanics.forProfile({
    mechanicsId: SRD_MECHANICS_ID,
  });
  const uploads = { encoder: browserEncoder(), put: fetchPut(), cut: browserCutter() };
  const recorder = createRecorder({ now: () => new Date() });
  const url = env.VITE_SUPABASE_URL;
  const anonKey = env.VITE_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    return {
      auth: createUnconfiguredAuth(),
      account: createUnconfiguredAccount(),
      characters: createUnconfiguredCharacters(),
      campaigns: createUnconfiguredCampaigns(),
      seats: createUnconfiguredSeats(),
      homebrew: createUnconfiguredHomebrew(),
      dossiers: createUnconfiguredDossiers(),
      towns: createUnconfiguredTowns(),
      maps: createUnconfiguredMaps(),
      dice: createUnconfiguredDice(),
      gameLog: createUnconfiguredGameLog(),
      board: createUnconfiguredBoard(),
      tableEvents: createUnconfiguredTableEvents(),
      turn: createUnconfiguredTurn(),
      combat: createUnconfiguredCombat(),
      sessions: createUnconfiguredSessions(),
      ending: createUnconfiguredEnding(),
      rest: createUnconfiguredRest(),
      ambient,
      movement,
      combatRules,
      feedback: createUnconfiguredFeedback(),
      recorder,
      gm: createUnconfiguredGm(),
      copilot: createUnconfiguredCopilot(),
      writer: createUnconfiguredWriter(),
      companions: createUnconfiguredCompanions(),
      assets: createUnconfiguredAssets(),
      uploads,
      compendium,
      illustrations,
      profiles,
      random,
      sound,
      effectSettings,
      features: { accounts: false, googleSignIn: false },
    };
  }
  const apis = createSupabaseApis(url, anonKey, recorder.watch);
  const local = bridge?.(apis.accessToken);
  const assets = createSupabaseAssets(apis.assets);
  const board = forgettingDeletedBoardBackground(createSupabaseBoard(apis.board), assets);
  return {
    auth: createSupabaseAuth(apis.auth, appUrl(origin), recoveryUrl(origin)),
    account: createSupabaseAccount(apis.account),
    characters: forgettingDroppedPortraits(createSupabaseCharacters(apis.characters), assets),
    campaigns: forgettingDeletedCampaignBackgrounds(
      createSupabaseCampaigns(apis.campaigns),
      board,
      assets,
    ),
    seats: createSupabaseSeats(apis.seats),
    homebrew: createSupabaseHomebrew(apis.homebrew),
    dossiers: createSupabaseDossiers(apis.dossiers),
    towns: createSupabaseTowns(apis.towns),
    maps: forgettingDroppedBackgrounds(createSupabaseMaps(apis.maps), assets),
    dice: createSupabaseDice(apis.dice),
    gameLog: createSupabaseGameLog(apis.gameLog),
    board,
    tableEvents: createSupabaseTableEvents(apis.tableEvents),
    turn: createSupabaseTurn({
      ...apis.turn,
      functions: local?.functions ?? apis.turn.functions,
    }),
    combat: createSupabaseCombat(apis.combat),
    sessions: createSupabaseSessions({
      ...apis.sessions,
      functions: local?.functions ?? apis.sessions.functions,
    }),
    ending: createSupabaseEnding(apis.ending),
    rest: createSupabaseRest(apis.rest),
    ambient,
    movement,
    combatRules,
    feedback: createSupabaseFeedback(apis.feedback),
    recorder,
    gm: local?.gm ?? createSupabaseGm(apis.gm),
    copilot: createSupabaseCopilot({
      ...apis.copilot,
      functions: local?.functions ?? apis.copilot.functions,
    }),
    writer: local?.writer ?? createSupabaseCampaignWriter(apis.gm),
    companions: createSupabaseCompanionWriter({
      ...apis.companions,
      functions: local?.functions ?? apis.companions.functions,
    }),
    assets,
    uploads,
    compendium,
    illustrations,
    profiles,
    random,
    sound,
    effectSettings,
    features: { accounts: true, googleSignIn: env.VITE_GOOGLE_AUTH === '1' },
  };
}
