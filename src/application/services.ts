import type { AccountGateway } from './account/AccountGateway';
import type { AssetGateway } from './assets/AssetGateway';
import type { AuthGateway } from './auth/AuthGateway';
import type { BoardGateway } from './board/BoardGateway';
import type { MapRepository } from './board/MapRepository';
import type { CampaignAccess } from './campaign/CampaignAccess';
import type { CharacterRepository } from './character/CharacterRepository';
import type { ProfileSource } from './character/wizard/ProfileSource';
import type { RandomSource } from './character/wizard/RandomSource';
import type { CompendiumRepository } from './compendium/CompendiumRepository';
import type { DiceGateway } from './dice/DiceGateway';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = {
  auth: AuthGateway;
  account: AccountGateway;
  characters: CharacterRepository;
  campaigns: CampaignAccess;
  maps: MapRepository;
  dice: DiceGateway;
  board: BoardGateway;
  assets: AssetGateway;
  compendium: CompendiumRepository;
  profiles: ProfileSource;
  random: RandomSource;
  features: Features;
};
