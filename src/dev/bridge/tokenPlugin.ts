import { readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { BRIDGE_TOKEN_PATH } from '../../infrastructure/ai/bridgeProtocol.ts';

function isLoopback(address: string | undefined): boolean {
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(address as string);
}

/** A page on a rebound domain would not ask by a local name. */
function isLocalHost(host: string | undefined): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(`http://${host ?? '.'}`).hostname);
}

/** Only for local names, against DNS rebinding; never through `import.meta.env`. */
export function gmBridgeToken(tokenFile: string): Plugin {
  return {
    name: 'gm-bridge-token',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use((request, response, next) => {
        if (request.url !== BRIDGE_TOKEN_PATH) return next();
        const headers = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' };
        if (!isLoopback(request.socket.remoteAddress) || !isLocalHost(request.headers.host)) {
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
