import type { AccountGateway } from './account/AccountGateway';
import type { AuthGateway } from './auth/AuthGateway';
import type { CampaignAccess } from './campaign/CampaignAccess';
import type { CharacterRepository } from './character/CharacterRepository';
import type { CompendiumRepository } from './compendium/CompendiumRepository';
import type { DiceGateway } from './dice/DiceGateway';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = {
  auth: AuthGateway;
  account: AccountGateway;
  characters: CharacterRepository;
  campaigns: CampaignAccess;
  dice: DiceGateway;
  compendium: CompendiumRepository;
  features: Features;
};
