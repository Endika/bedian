import type { GameMasterAI } from '../application/ai/GameMasterAI';
import type { PriceTable } from '../domain/ai/CostLedger';
import type { AmbientScript } from '../domain/ambient/AmbientScript';
import type { ServerAwardApi } from '../infrastructure/supabase/serverAwardStore';
import type { ServerBoardCreatorApi } from '../infrastructure/supabase/serverBoardCreator';
import type { ServerBoardApi } from '../infrastructure/supabase/serverBoardStore';
import type { ServerCampaignAccessApi } from '../infrastructure/supabase/serverCampaignAccess';
import type { ServerCampaignBoardsApi } from '../infrastructure/supabase/serverCampaignBoards';
import type { ServerCampaignApi } from '../infrastructure/supabase/serverCampaignTable';
import type { ServerCombatApi } from '../infrastructure/supabase/serverCombatStore';
import type { ServerConcentrationApi } from '../infrastructure/supabase/serverConcentrations';
import type { ServerFightersApi } from '../infrastructure/supabase/serverFighters';
import type { ServerGameLogApi } from '../infrastructure/supabase/serverGameLogStore';
import type { ServerGiftApi } from '../infrastructure/supabase/serverGiftStore';
import type { ServerLastingApi } from '../infrastructure/supabase/serverLastingEffects';
import type { ServerMapApi } from '../infrastructure/supabase/serverMapLibrary';
import type { ServerVitalsApi } from '../infrastructure/supabase/serverPartyVitals';
import type { ServerPlaceApi } from '../infrastructure/supabase/serverPlaceSource';
import type { ServerProposalApi } from '../infrastructure/supabase/serverProposalStore';
import type { ServerRestApi } from '../infrastructure/supabase/serverRestStore';
import type { ServerRollsApi } from '../infrastructure/supabase/serverRollStore';
import type { ServerRoundApi } from '../infrastructure/supabase/serverRoundLog';
import type { ServerSearchApi } from '../infrastructure/supabase/serverSearchStore';
import type { ServerNotesApi } from '../infrastructure/supabase/serverSessionNotes';
import type { ServerSessionApi } from '../infrastructure/supabase/serverSessionSummaries';
import type { ServerStoryApi } from '../infrastructure/supabase/serverStoryLog';
import type { ServerTownsfolkApi } from '../infrastructure/supabase/serverTownsfolk';
import type { ServerTrapApi } from '../infrastructure/supabase/serverTrapStates';
import type { ServerTurnApi } from '../infrastructure/supabase/serverTurnStore';
import type { ServerWalkApi } from '../infrastructure/supabase/serverWalkStore';
import type { CompanionProfiles } from '../server/ai/companionDraftPorts';
import type { CompanionSceneSource } from '../server/ai/companionPorts';
import type { CreatureSource, TextModelPort } from '../server/ai/dossierPorts';
import type { SceneSource } from '../server/ai/gmPorts';
import type { SpendReserver } from '../server/ai/ports';
import type { AuthApi } from '../server/auth';
import type { Telemetry } from '../server/telemetry/Telemetry';

export type GmCompositionDeps = {
  /** A service-role client: it bypasses row level security, so only a server host may hold it. */
  admin: ServerTownsfolkApi &
    ServerBoardApi &
    ServerCampaignAccessApi &
    ServerCampaignBoardsApi &
    ServerBoardCreatorApi &
    ServerWalkApi &
    ServerRollsApi &
    ServerCampaignApi &
    ServerProposalApi &
    ServerGameLogApi &
    ServerTurnApi &
    ServerRoundApi &
    ServerMapApi &
    ServerPlaceApi &
    ServerCombatApi &
    ServerFightersApi &
    ServerConcentrationApi &
    ServerLastingApi &
    ServerVitalsApi &
    ServerSessionApi &
    ServerNotesApi &
    ServerTrapApi &
    ServerSearchApi &
    ServerRestApi &
    ServerStoryApi &
    ServerGiftApi &
    ServerAwardApi;
  gm: GameMasterAI;
  /** The same model for the jobs that need no tools: it writes the dossier of a campaign and its companions. */
  text: TextModelPort;
  /** The model of the summaries, with the shorter calls they need; without one they use `text`. */
  summaryText?: TextModelPort;
  /** The creatures a dossier may name, by rule profile. */
  creatures: CreatureSource;
  /** The rules of each profile, which a companion is built with. */
  profiles: CompanionProfiles;
  /** The library of ambient scripts: what each townsperson does when the round walks them. */
  ambientScripts: readonly AmbientScript[];
  /** What the model reads each turn and who may speak. */
  scenes: SceneSource;
  /** What an AI companion reads each turn, with its own personality. */
  companionScenes: CompanionSceneSource;
  /** Books the spend of every model call before it is made, and settles it afterwards. */
  reserver: SpendReserver;
  prices: PriceTable;
  log(code: string): void;
  telemetry: Telemetry;
  /** The Auth API as the person with this JWT sees it. */
  authApiFor(jwt: string): AuthApi;
  allowedOrigin: string;
  /** Keeps the host alive for a work that nobody waits for. */
  background(work: Promise<void>): void;
  /** How long a step of the round belongs to whoever took it, before it counts as lost. */
  leaseSeconds: number;
  /** False when no model is wired (the game master is the unavailable one), so the round is never tried. */
  modelConfigured: boolean;
};
