import { render } from '@testing-library/preact';
import type { Features, Services } from '../../src/application/services';
import { App } from '../../src/ui/App';
import { ServicesProvider } from '../../src/ui/services/ServicesProvider';
import { createFakeAccount, type FakeAccount } from '../fakes/fakeAccount';
import { createFakeAuth, type FakeAuth } from '../fakes/fakeAuth';
import { createFakeCampaignStore } from '../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../fakes/fakeCharacters';
import { createFakeCompendium, type FakeCompendium } from '../fakes/fakeCompendium';
import { createFakeDiceStore } from '../fakes/fakeDice';

type Setup = {
  auth?: FakeAuth;
  account?: FakeAccount;
  compendium?: FakeCompendium;
  characters?: Services['characters'];
  campaigns?: Services['campaigns'];
  dice?: Services['dice'];
  features?: Partial<Features>;
};

export function renderApp(path: string, setup: Setup = {}) {
  const auth = setup.auth ?? createFakeAuth({ 'ana@example.com': 'secret123' });
  const account = setup.account ?? createFakeAccount();
  const compendium = setup.compendium ?? createFakeCompendium();
  const services: Services = {
    auth,
    account,
    characters: setup.characters ?? createFakeCharacterStore().as('ana'),
    campaigns: setup.campaigns ?? createFakeCampaignStore().as('ana'),
    dice: setup.dice ?? createFakeDiceStore().as('ana'),
    compendium,
    features: { accounts: true, googleSignIn: false, ...setup.features },
  };
  history.replaceState(null, '', path);
  const view = render(
    <ServicesProvider services={services}>
      <App />
    </ServicesProvider>,
  );
  return { auth, account, compendium, view };
}
