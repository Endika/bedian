// Generated from src/server/ai/gmProgress.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { GmDoing } from '../../domain/campaign/gmDoing.ts';

export type GmProgress = { doing: GmDoing; step: number; maxSteps: number };

const DOING: Readonly<Record<string, GmDoing>> = {
  move_token: 'moving',
  go_to_place: 'travelling',
  search: 'looking',
  reveal: 'looking',
  touch: 'looking',
  start_combat: 'fighting',
  attack: 'fighting',
  end_turn: 'fighting',
  end_combat: 'fighting',
};

/** By the last call of the step before, or none on the first one. */
export function doingAfter(calls: readonly { name: string }[] | null): GmDoing {
  if (calls === null) return 'reading';
  const last = calls.at(-1);
  if (last === undefined) return 'telling';
  return Object.hasOwn(DOING, last.name) ? (DOING[last.name] as GmDoing) : 'resolving';
}
