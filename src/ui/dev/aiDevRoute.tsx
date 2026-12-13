import { createBridgeCallsClient } from '../../infrastructure/ai/bridgeCalls';
import type { AppRoute } from '../routes';
import { AiDevPanel } from './AiDevPanel';

/** The development panel's page, for an app that has the local bridge: it is never in `routes`. */
export function aiDevRoute(deps: Parameters<typeof createBridgeCallsClient>[0]): AppRoute {
  const client = createBridgeCallsClient(deps);
  return {
    path: '/dev/ia',
    title: 'Llamadas a la IA',
    component: () => <AiDevPanel client={client} />,
    inNav: false,
  };
}
