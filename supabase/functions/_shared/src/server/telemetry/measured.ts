// Generated from src/server/telemetry/measured.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { SpendReserver } from '../ai/ports.ts';
import type { AiTask, Telemetry } from './Telemetry.ts';

export const measuredReserver = (
  reserver: SpendReserver,
  telemetry: Telemetry,
  task: AiTask,
): SpendReserver => ({
  async reserve(request) {
    const reserved = await reserver.reserve(request);
    if (!reserved.ok) telemetry.report({ kind: 'ai_failure', task, code: reserved.error });
    return reserved;
  },
  settle(id, call) {
    const { userId: _userId, campaignId: _campaignId, role: _role, ...numbers } = call;
    telemetry.report({ kind: 'ai_call', task, ...numbers });
    return reserver.settle(id, call);
  },
});

type Answer = { ok: true } | { ok: false; error: string };

export const measuredCall =
  <Request, Reply extends Answer>(
    call: (request: Request) => Promise<Reply>,
    telemetry: Telemetry,
    task: AiTask,
  ) =>
  async (request: Request): Promise<Reply> => {
    const reply = await call(request);
    if (!reply.ok) telemetry.report({ kind: 'ai_failure', task, code: reply.error });
    return reply;
  };

/** What follows a colon stays in the log. */
export const measuredLog =
  (log: (line: string) => void, telemetry: Telemetry) =>
  (line: string): void => {
    log(line);
    telemetry.report({ kind: 'notice', code: line.replace(/:.*/s, '') });
  };
