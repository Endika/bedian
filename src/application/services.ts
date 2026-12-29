import type { CombatPolicy } from '../domain/mechanics/CombatPolicy';
import type { MovementPolicy } from '../domain/mechanics/MovementPolicy';
import type { AccountGateway } from './account/AccountGateway';
import type { CopilotGateway } from './ai/CopilotGateway';
import type { GmGateway } from './ai/GmGateway';
import type { AmbientLibrary } from './ambient/AmbientLibrary';
import type { TownGateway } from './ambient/TownGateway';
import type { AssetGateway } from './assets/AssetGateway';
import type { Illustrations } from './assets/Illustrations';
import type { ImageEncoder } from './assets/ImageEncoder';
import type { PortraitCutter } from './assets/portraitEditor';
import type { PutObject } from './assets/uploadImage';
import type { AuthGateway } from './auth/AuthGateway';
import type { BoardGateway } from './board/BoardGateway';
import type { MapRepository } from './board/MapRepository';
import type { CampaignAccess } from './campaign/CampaignAccess';
import type { CampaignSeats } from './campaign/CampaignSeats';
import type { CompanionWriter } from './campaign/companion/CompanionWriter';
import type { CampaignWriter } from './campaign/dossier/CampaignWriter';
import type { DossierRepository } from './campaign/dossier/DossierRepository';
import type { HomebrewGrants } from './campaign/HomebrewGrants';
import type { HomebrewRulings } from './campaign/HomebrewRulings';
import type { EndingGateway } from './campaign/play/EndingGateway';
import type { CharacterRepository } from './character/CharacterRepository';
import type { ProfileSource } from './character/wizard/ProfileSource';
import type { RandomSource } from './character/wizard/RandomSource';
import type { CombatGateway } from './combat/CombatGateway';
import type { CompendiumRepository } from './compendium/CompendiumRepository';
import type { DiceGateway } from './dice/DiceGateway';
import type { EffectSettingsStore } from './effects/effectSettings';
import type { SoundPlayer } from './effects/SoundPlayer';
import type { FeedbackGateway } from './feedback/FeedbackGateway';
import type { Recorder } from './feedback/recorder';
import type { GameLogGateway } from './gamelog/GameLogGateway';
import type { RestGateway } from './rest/RestGateway';
import type { SessionGateway } from './table/SessionGateway';
import type { TableEvents } from './table/TableEvents';
import type { TurnGateway } from './table/TurnGateway';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = {
  auth: AuthGateway;
  account: AccountGateway;
  characters: CharacterRepository;
  campaigns: CampaignAccess;
  seats: CampaignSeats;
  /** Rulings on homebrew items and gifts of them. */
  homebrew: HomebrewRulings & HomebrewGrants;
  dossiers: DossierRepository;
  towns: TownGateway;
  writer: CampaignWriter;
  companions: CompanionWriter;
  maps: MapRepository;
  dice: DiceGateway;
  gameLog: GameLogGateway;
  board: BoardGateway;
  /** Screens still ask now and then in case a change is not heard. */
  tableEvents: TableEvents;
  /** Who the round waits for, and pushing it on. */
  turn: TurnGateway;
  combat: CombatGateway;
  sessions: SessionGateway;
  ending: EndingGateway;
  rest: RestGateway;
  ambient: AmbientLibrary;
  /** To show a route before the server judges it. */
  movement: MovementPolicy;
  /** To warn of the attack a route would provoke. */
  combatRules: CombatPolicy;
  gm: GmGateway;
  feedback: FeedbackGateway;
  recorder: Recorder;
  /** For a table run by a person. */
  copilot: CopilotGateway;
  assets: AssetGateway;
  uploads: { encoder: ImageEncoder; put: PutObject; cut: PortraitCutter };
  compendium: CompendiumRepository;
  illustrations: Illustrations;
  profiles: ProfileSource;
  random: RandomSource;
  /** Plays only after a gesture. */
  sound: SoundPlayer;
  /** Per device. */
  effectSettings: EffectSettingsStore;
  features: Features;
};
