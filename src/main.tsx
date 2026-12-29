import { render } from 'preact';
import { createServices } from './bootstrap/container';
import { reportCrashes } from './bootstrap/crashes';
import { App } from './ui/App';
import { ServicesProvider } from './ui/services/ServicesProvider';
import './ui/theme/fonts.css';
import './ui/theme/tokens.css';
import { browserStorage } from './application/shared/storage';
import { applyThemeChoice, readThemeChoice } from './application/theme/theme';
import type { BridgeGmDeps } from './infrastructure/ai/bridgeGm';
import { DEFAULT_BRIDGE_URL } from './infrastructure/ai/bridgeProtocol';
import { staleChunkReload } from './ui/staleChunk';

staleChunkReload.listen(window);
reportCrashes(window, import.meta.env.VITE_POSTHOG_KEY, __APP_VERSION__);
const root = document.getElementById('app');
if (!root) throw new Error('Missing #app element');
applyThemeChoice(document.documentElement, readThemeChoice(browserStorage()));
// The local game master bridge exists only in `npm run dev`: in a build `DEV` is false and the
// import, with everything behind it, is gone.
const bridge =
  import.meta.env.DEV && import.meta.env.VITE_GM === 'bridge'
    ? {
        ...(await import('./infrastructure/ai/bridgeGm')),
        ...(await import('./infrastructure/ai/bridgeCampaignWriter')),
      }
    : null;
const bridgeUrl = import.meta.env.VITE_GM_BRIDGE_URL || DEFAULT_BRIDGE_URL;
const devRoutes = import.meta.env.DEV
  ? [
      (await import('./ui/dev/effectsDevRoute')).effectsDevRoute,
      ...(bridge
        ? [
            (await import('./ui/dev/aiDevRoute')).aiDevRoute({
              url: bridgeUrl,
              fetch: (input, init) => fetch(input, init),
            }),
          ]
        : []),
    ]
  : [];
const services = createServices(
  import.meta.env,
  window.location.origin,
  bridge
    ? (accessToken) => {
        const deps: BridgeGmDeps = {
          url: bridgeUrl,
          fetch: (input, init) => fetch(input, init),
          accessToken,
        };
        return {
          gm: bridge.createBridgeGm(deps),
          writer: bridge.createBridgeCampaignWriter(deps),
          functions: bridge.createBridgeFunctions(deps),
        };
      }
    : undefined,
);
window.addEventListener('error', ({ error }) => services.recorder.failed(error));
window.addEventListener('unhandledrejection', ({ reason }) => services.recorder.failed(reason));
render(
  <ServicesProvider services={services}>
    <App extraRoutes={devRoutes} />
  </ServicesProvider>,
  root,
);
