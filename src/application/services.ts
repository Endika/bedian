import type { AccountGateway } from './account/AccountGateway';
import type { AuthGateway } from './auth/AuthGateway';
import type { CompendiumRepository } from './compendium/CompendiumRepository';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = {
  auth: AuthGateway;
  account: AccountGateway;
  compendium: CompendiumRepository;
  features: Features;
};
