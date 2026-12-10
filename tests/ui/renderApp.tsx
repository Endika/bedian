import { render } from '@testing-library/preact';
import type { Features, Services } from '../../src/application/services';
import { App } from '../../src/ui/App';
import { ServicesProvider } from '../../src/ui/services/ServicesProvider';
import { createFakeAccount, type FakeAccount } from '../fakes/fakeAccount';
import { createFakeAuth, type FakeAuth } from '../fakes/fakeAuth';

type Setup = {
  auth?: FakeAuth;
  account?: FakeAccount;
  features?: Partial<Features>;
};

export function renderApp(path: string, setup: Setup = {}) {
  const auth = setup.auth ?? createFakeAuth({ 'ana@example.com': 'secret123' });
  const account = setup.account ?? createFakeAccount();
  const services: Services = {
    auth,
    account,
    features: { accounts: true, googleSignIn: false, ...setup.features },
  };
  history.replaceState(null, '', path);
  const view = render(
    <ServicesProvider services={services}>
      <App />
    </ServicesProvider>,
  );
  return { auth, account, view };
}
