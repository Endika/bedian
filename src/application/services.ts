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
  /** What each game master decided about the homebrew items of the characters, and those they give. */
  homebrew: HomebrewRulings & HomebrewGrants;
  dossiers: DossierRepository;
  towns: TownGateway;
  /** Drafts the dossier of a campaign with the AI. */
  writer: CampaignWriter;
  /** Creates the AI companions of a table from a free concept. */
  companions: CompanionWriter;
  maps: MapRepository;
  dice: DiceGateway;
  /** The record of the game: what happened at a table, in order. */
  gameLog: GameLogGateway;
  board: BoardGateway;
  /** What changes at a table, heard as it happens; the screens still ask now and then in case it is not heard. */
  tableEvents: TableEvents;
  /** The round of the table: who it waits for, and the way to push it on. */
  turn: TurnGateway;
  /** The combat of the table: what each person is told of it, and how it starts, goes on and ends. */
  combat: CombatGateway;
  /** The sessions of a table: when the game master opens and closes them. */
  sessions: SessionGateway;
  /** The end of an adventure, with the experience of everybody. */
  ending: EndingGateway;
  /** The day of the game and its long rests. */
  rest: RestGateway;
  /** The background characters the game master places on the board. */
  ambient: AmbientLibrary;
  /** How the rules of the table price a step, to show a route before the server judges it. */
  movement: MovementPolicy;
  /** How the rules of the table fight, to warn of the attack a route would provoke before the server works it out. */
  combatRules: CombatPolicy;
  gm: GmGateway;
  /** The proposals of the AI for a table run by a person, and what the gm publishes from them. */
  copilot: CopilotGateway;
  assets: AssetGateway;
  /** What the browser does to a file on its way to the bucket: shrinking it, cutting a portrait out of it and sending it. */
  uploads: { encoder: ImageEncoder; put: PutObject; cut: PortraitCutter };
  compendium: CompendiumRepository;
  illustrations: Illustrations;
  profiles: ProfileSource;
  random: RandomSource;
  /** The sounds of the table, which the browser plays only after a gesture of the person. */
  sound: SoundPlayer;
  /** What the person chose for the effects and sounds of a fight, on this device. */
  effectSettings: EffectSettingsStore;
  features: Features;
};
