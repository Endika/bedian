import type { PutObject } from '../../application/assets/uploadImage';

/** `PUT` to a server-signed URL; false on any failure, including a request that never arrived. */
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
