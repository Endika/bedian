import { isObject } from '../../domain/shared/schema';
import type { RequestHandler } from '../endpoint';

export const rollOrReveal =
  ({ roll, reveal }: { roll: RequestHandler; reveal: RequestHandler }): RequestHandler =>
  (userId, body) =>
    (isObject(body) && body.action === 'reveal' ? reveal : roll)(userId, body);
