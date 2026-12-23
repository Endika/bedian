import { isObject } from '../../domain/shared/schema';
import type { RequestHandler } from '../endpoint';

/** Reveals a hidden roll when the body says `{ action: 'reveal' }`, and rolls for anything else. */
export const rollOrReveal =
  ({ roll, reveal }: { roll: RequestHandler; reveal: RequestHandler }): RequestHandler =>
  (userId, body) =>
    (isObject(body) && body.action === 'reveal' ? reveal : roll)(userId, body);
