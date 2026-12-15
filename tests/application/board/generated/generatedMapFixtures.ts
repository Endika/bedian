import { buildMapFromPlan } from '../../../../src/application/board/generated/buildMap';
import type { GeneratedMap } from '../../../../src/application/campaign/dossier/CampaignWriter';
import { parseRoomPlan } from '../../../../src/domain/board/plan/parseRoomPlan';
import { RAW_PLAN } from '../../../domain/board/plan/planFixtures';

/** The map the program draws from a plan a model wrote, with ids that count up. */
export function mapOf(raw: unknown = RAW_PLAN): GeneratedMap {
  const parsed = parseRoomPlan(raw);
  if (!parsed.ok) throw new Error('the plan of the fixture is not valid');
  let next = 0;
  return { name: parsed.plan.name, map: buildMapFromPlan(parsed.plan, () => `id-${++next}`) };
}
