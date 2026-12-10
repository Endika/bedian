import type { AccountGateway } from './account/AccountGateway';
import type { AuthGateway } from './auth/AuthGateway';

export type Features = { accounts: boolean; googleSignIn: boolean };

export type Services = { auth: AuthGateway; account: AccountGateway; features: Features };
