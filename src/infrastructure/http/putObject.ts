import type { PutObject } from '../../application/assets/uploadImage';

/** Sends the file with the `PUT` the server signed; false for any answer that is not a success and for a request that never arrived. */
export function fetchPut(send: typeof fetch = (...args) => fetch(...args)): PutObject {
  return async (url, headers, bytes) => {
    try {
      const reply = await send(url, { method: 'PUT', headers, body: bytes as BodyInit });
      return reply.ok;
    } catch {
      return false;
    }
  };
}
