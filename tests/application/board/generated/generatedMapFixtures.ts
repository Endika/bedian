import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import type { GeneratedMap } from '../../../../src/application/campaign/dossier/CampaignWriter';
import { parseRoomPlan } from '../../../../src/domain/board/plan/parseRoomPlan';
import { RAW_PLAN } from '../../../domain/board/plan/planFixtures';

/** The map the program draws from a plan a model wrote, with ids that count up. */
export function mapOf(raw: unknown = RAW_PLAN, secrets = false): GeneratedMap {
  const parsed = parseRoomPlan(raw, { secrets });
  if (!parsed.ok) throw new Error('the plan of the fixture is not valid');
  let next = 0;
  return { name: parsed.plan.name, map: buildMapFromPlan(parsed.plan, () => `id-${++next}`) };
}

/** What a model writes when it is asked for traps and secrets: a trap, a secret and a secret door between rooms that have an ordinary way too. */
export const RAW_SECRET_PLAN = {
  ...RAW_PLAN,
  rooms: [
    { id: 'r1', name: 'Entrada', x: 0, y: 0, width: 4, height: 3 },
    { id: 'r2', name: 'Sala', x: 4, y: 0, width: 4, height: 3 },
    { id: 'r3', name: 'Cripta', x: 0, y: 3, width: 8, height: 3 },
  ],
  doors: [
    { from: 'r1', to: 'r2' },
    { from: 'r1', to: 'r3' },
    { from: 'r2', to: 'r3', secret: true },
  ],
  lights: [],
  secrets: [
    { room: 'r2', kind: 'trap', trap: 'falling-net', text: 'Un hilo', dc: 12 },
    { room: 'r3', kind: 'secret', text: 'Una palanca', dc: 15 },
  ],
};
