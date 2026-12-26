import { observing } from '../_runtime/observing.ts';
import { connect } from '../_runtime/project.ts';
import {
  createServerGameEventStore,
  type ServerGameLogApi,
} from '../_shared/src/infrastructure/supabase/serverGameLogStore.ts';
import {
  createServerMembership,
  type ServerRollsApi,
} from '../_shared/src/infrastructure/supabase/serverRollStore.ts';
import {
  createServerSessionResumer,
  type ServerSessionResumerApi,
} from '../_shared/src/infrastructure/supabase/serverSessionResumer.ts';
import { answerWith, createEndpoint } from '../_shared/src/server/endpoint.ts';
import { createMessageHandler } from '../_shared/src/server/gamelog/messageHandler.ts';

const project = connect('table');
const admin = project.admin<ServerGameLogApi & ServerRollsApi & ServerSessionResumerApi>();

const { onFault } = observing('table');

Deno.serve(
  createEndpoint({
    allowedOrigin: project.allowedOrigin,
    onFault,
    // A message is at most 2 000 characters, which is under 8 KiB of UTF-8 with the rest of the body.
    maxBodyBytes: 12_288,
    authenticate: project.authenticate,
    handlers: answerWith(
      'event',
      createMessageHandler({
        store: createServerGameEventStore(admin),
        membership: createServerMembership(admin),
        sessions: createServerSessionResumer(admin),
      }),
    ),
  }),
);
