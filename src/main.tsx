import { render } from 'preact';
import { createServices } from './bootstrap/container';
import { App } from './ui/App';
import { ServicesProvider } from './ui/services/ServicesProvider';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import { browserStorage } from './application/shared/storage';
import { applyThemeChoice, readThemeChoice } from './application/theme/theme';
import { DEFAULT_BRIDGE_URL } from './infrastructure/ai/bridgeProtocol';

const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
applyThemeChoice(document.documentElement, readThemeChoice(browserStorage()));
// The local game master bridge exists only in `npm run dev`: in a build `DEV` is false and the
// import, with everything behind it, is gone.
const bridge =
  import.meta.env.DEV && import.meta.env.VITE_GM === 'bridge'
    ? await import('./infrastructure/ai/bridgeGm')
    : null;
const services = createServices(
  import.meta.env,
  window.location.origin,
  bridge
    ? (accessToken) =>
        bridge.createBridgeGm({
          url: import.meta.env.VITE_GM_BRIDGE_URL || DEFAULT_BRIDGE_URL,
          fetch: (input, init) => fetch(input, init),
          accessToken,
        })
    : undefined,
);
render(
  <ServicesProvider services={services}>
    <App />
  </ServicesProvider>,
  root,
);
