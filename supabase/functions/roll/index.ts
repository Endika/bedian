import { observing } from '../_runtime/observing.ts';
import { connect } from '../_runtime/project.ts';
import { cryptoRng } from '../_shared/src/infrastructure/random/cryptoRng.ts';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerMembership,
  createServerRevealStore,
  createServerRollStore,
  createServerSettings,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import { createRevealHandler } from '../_shared/src/server/dice/revealHandler.ts';
import { createRollHandler } from '../_shared/src/server/dice/rollHandler.ts';
import { rollOrReveal } from '../_shared/src/server/dice/rollOrReveal.ts';
import { answerWith, createEndpoint } from '../_shared/src/server/endpoint.ts';
import { createRollEvents } from '../_shared/src/server/gamelog/rollEvents.ts';

const project = connect('roll');
const admin = project.admin<ServerRollsApi & ServerGameLogApi>();

const events = createRollEvents(createServerGameEventStore(admin));

const { onFault } = observing('roll');

Deno.serve(
  createEndpoint({
    allowedOrigin: project.allowedOrigin,
    onFault,
    maxBodyBytes: 4096,
    authenticate: project.authenticate,
    handlers: rollOrReveal({
      roll: answerWith(
        'roll',
        createRollHandler({
          store: createServerRollStore(admin),
          membership: createServerMembership(admin),
          settings: createServerSettings(admin),
          events,
          rng: cryptoRng((array) => crypto.getRandomValues(array)),
          sha256: async (data) => new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
          newId: () => crypto.randomUUID(),
        }),
      ),
      reveal: answerWith(
        'roll',
        createRevealHandler({ store: createServerRevealStore(admin), events }),
      ),
    }),
  }),
);
