import type { AccountGateway } from './account/AccountGateway';
import type { AuthGateway } from './auth/AuthGateway';
import type { CharacterRepository } from './character/CharacterRepository';
import type { CompendiumRepository } from './compendium/CompendiumRepository';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = {
  auth: AuthGateway;
  account: AccountGateway;
  characters: CharacterRepository;
  compendium: CompendiumRepository;
  features: Features;
};
