import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { BRIDGE_TOKEN_PATH } from '../../infrastructure/ai/bridgeProtocol.ts';

const LOOPBACK_ADDRESSES = ['127.0.0.1', '::1', '::ffff:127.0.0.1'];
const LOCAL_HOSTNAMES = ['localhost', '127.0.0.1', '[::1]'];

/** Whether the page asked for this machine by its own name: a page on a rebound domain would not. */
const isLocalHost = (host: string | undefined): boolean =>
  LOCAL_HOSTNAMES.includes(new URL(`http://${host ?? '.'}`).hostname);

/**
 * Serves the bridge's token to the page, from the dev server only (the plugin does not exist in a
 * build) and only to a client on this machine that asks for it by this machine's name, so a page
 * on another domain pointed at this machine (DNS rebinding) gets nothing. The token never goes
 * through `import.meta.env`.
 */
export function gmBridgeToken(tokenFile: string): Plugin {
  return {
    name: 'gm-bridge-token',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url !== BRIDGE_TOKEN_PATH) return next();
        const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' };
        if (
          !LOOPBACK_ADDRESSES.includes(request.socket.remoteAddress ?? '') ||
          !isLocalHost(request.headers.host)
        ) {
          response.writeHead(403, headers).end();
          return;
        }
        let token: string | null = null;
        try {
          token = readFileSync(tokenFile, 'utf-8');
        } catch {
          // The bridge has not started: there is no token to give.
        }
        response.writeHead(token === null ? 404 : 200, headers).end(token ?? '');
      });
    },
  };
}
