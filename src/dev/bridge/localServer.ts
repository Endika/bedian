import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';

export const LOOPBACK = '127.0.0.1';

type Handle = (request: Request) => Promise<Response>;

function toRequest(incoming: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (let index = 0; index < incoming.rawHeaders.length; index += 2) {
    headers.append(incoming.rawHeaders[index] as string, incoming.rawHeaders[index + 1] as string);
  }
  const method = incoming.method as string;
  const hasBody = method !== 'GET' && method !== 'HEAD';
  return new Request(new URL(incoming.url as string, origin), {
    method,
    headers,
    ...(hasBody ? { body: Readable.toWeb(incoming) as ReadableStream, duplex: 'half' } : {}),
  });
}

async function respond(outgoing: ServerResponse, response: Response): Promise<void> {
  outgoing.writeHead(response.status, Object.fromEntries(response.headers));
  outgoing.end(Buffer.from(await response.arrayBuffer()));
}

/**
 * Serves a web-standard handler on the loopback interface and nowhere else: any other host is
 * refused, as the bridge must never be reachable from the network.
 */
export async function listenLocal(options: {
  host: string;
  port: number;
  handle: Handle;
}): Promise<{ port: number; close(): Promise<void> }> {
  if (options.host !== LOOPBACK) throw new Error(`the bridge only listens on ${LOOPBACK}`);
  const server = createServer(async (incoming, outgoing) => {
    let response: Response;
    try {
      response = await options.handle(toRequest(incoming, `http://${LOOPBACK}`));
    } catch {
      response = new Response('{"error":"unavailable"}', {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      });
    }
    await respond(outgoing, response);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(options.port, LOOPBACK, resolve);
  });
  return {
    port: (server.address() as AddressInfo).port,
    close: () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve());
        server.closeAllConnections();
      }),
  };
}
