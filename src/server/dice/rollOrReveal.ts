import type { RequestHandler } from '../endpoint';
import { isRecord } from '../record';

/** Reveals a hidden roll when the body says `{ action: 'reveal' }`, and rolls for anything else. */
export const rollOrReveal =
  ({ roll, reveal }: { roll: RequestHandler; reveal: RequestHandler }): RequestHandler =>
  (userId, body) =>
    (isRecord(body) && body.action === 'reveal' ? reveal : roll)(userId, body);
