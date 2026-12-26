// Generated from src/server/dice/rollOrReveal.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { isObject } from '../../domain/shared/schema.ts';
import type { RequestHandler } from '../endpoint.ts';

export const rollOrReveal =
  ({ roll, reveal }: { roll: RequestHandler; reveal: RequestHandler }): RequestHandler =>
  (userId, body) =>
    (isObject(body) && body.action === 'reveal' ? reveal : roll)(userId, body);
