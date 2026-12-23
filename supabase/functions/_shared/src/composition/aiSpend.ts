// Generated from src/composition/aiSpend.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { DEFAULT_LIMITS } from '../server/ai/budget.ts';
import type { TextModelPort } from '../server/ai/dossierPorts.ts';
import { measuredCall, measuredLog, measuredReserver } from '../server/telemetry/measured.ts';
import type { AiTask } from '../server/telemetry/Telemetry.ts';
import type { GmCompositionDeps } from './GmCompositionDeps.ts';

/** What each job of the model spends, and what is told of it: every call is booked, measured and logged under its task. */
export function composeSpend(deps: GmCompositionDeps) {
  const { telemetry } = deps;
  const log = measuredLog(deps.log, telemetry);
  const clock = { now: () => new Date() };
  const spendOn = (task: AiTask) => ({
    reserver: measuredReserver(deps.reserver, telemetry, task),
    clock,
    budget: DEFAULT_LIMITS,
    prices: deps.prices,
    log,
  });
  return {
    log,
    clock,
    writing: (task: AiTask, model: TextModelPort = deps.text) => ({
      ...spendOn(task),
      model: { complete: measuredCall(model.complete.bind(model), telemetry, task) },
    }),
    playing: (task: AiTask) => ({
      ...spendOn(task),
      gm: { takeTurn: measuredCall(deps.gm.takeTurn.bind(deps.gm), telemetry, task) },
    }),
  };
}

export type Spend = ReturnType<typeof composeSpend>;
