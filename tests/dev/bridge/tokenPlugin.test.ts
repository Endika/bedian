import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ViteDevServer } from 'vite';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { gmBridgeToken } from '../../../src/dev/bridge/tokenPlugin';

type Handler = (
  request: { url: string; socket: { remoteAddress?: string }; headers: { host?: string } },
  response: { writeHead(status: number, headers: object): { end(body?: string): void } },
  next: () => void,
) => void;

let dir: string;
let file: string;
beforeEach(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'plugin-'));
  file = path.join(dir, 'token');
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

function request(
  url: string,
  socket: { remoteAddress?: string } = { remoteAddress: '127.0.0.1' },
  headers: { host?: string } = { host: 'localhost:5173' },
) {
  let handler: Handler | null = null;
  const plugin = gmBridgeToken(file);
  (plugin.configureServer as (server: ViteDevServer) => void)({
    middlewares: {
      use: (middleware: Handler) => {
        handler = middleware;
      },
    },
  } as unknown as ViteDevServer);
  const out: { status?: number; headers?: object; body?: string | undefined; next: boolean } = {
    next: false,
  };
  (handler as unknown as Handler)(
    { url, socket, headers },
    {
      writeHead(status, headers) {
        out.status = status;
        out.headers = headers;
        return {
          end(body) {
            out.body = body;
          },
        };
      },
    },
    () => {
      out.next = true;
    },
  );
  return out;
}

const HEADERS = { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain' };

describe('the token plugin', () => {
  test('exists only while serving, never in a build', () => {
    const plugin = gmBridgeToken(file);
    expect(plugin.name).toBe('gm-bridge-token');
    expect(plugin.apply).toBe('serve');
  });

  test('gives the token to a client on this machine, uncached', () => {
    writeFileSync(file, 'the-token');
    for (const address of ['127.0.0.1', '::1', '::ffff:127.0.0.1']) {
      expect(request('/__gm-bridge/token', { remoteAddress: address })).toStrictEqual({
        status: 200,
        headers: HEADERS,
        body: 'the-token',
        next: false,
      });
    }
  });

  test('refuses a client from the network, with the token there or not', () => {
    writeFileSync(file, 'the-token');
    for (const socket of [
      { remoteAddress: '192.168.1.20' },
      { remoteAddress: '::ffff:10.0.0.1' },
      {},
    ]) {
      expect(request('/__gm-bridge/token', socket)).toStrictEqual({
        status: 403,
        headers: HEADERS,
        body: undefined,
        next: false,
      });
    }
  });

  test("gives it when asked by any of this machine's names", () => {
    writeFileSync(file, 'the-token');
    for (const host of ['localhost:5173', '127.0.0.1:5173', '[::1]:5173', 'localhost']) {
      expect(request('/__gm-bridge/token', undefined, { host })).toMatchObject({
        status: 200,
        body: 'the-token',
      });
    }
  });

  test('refuses a page that reaches this machine by another name, as a rebound domain would', () => {
    writeFileSync(file, 'the-token');
    for (const headers of [
      { host: 'evil.example:5173' },
      { host: 'localhost.evil.example' },
      { host: '192.168.1.20:5173' },
      {},
    ]) {
      expect(request('/__gm-bridge/token', undefined, headers)).toStrictEqual({
        status: 403,
        headers: HEADERS,
        body: undefined,
        next: false,
      });
    }
  });

  test('says there is none when the bridge has not started', () => {
    expect(request('/__gm-bridge/token')).toStrictEqual({
      status: 404,
      headers: HEADERS,
      body: '',
      next: false,
    });
  });

  test('leaves every other path to the dev server', () => {
    writeFileSync(file, 'the-token');
    for (const url of ['/', '/__gm-bridge/token/', '/__gm-bridge/token?x=1', '/__gm-bridge']) {
      expect(request(url)).toStrictEqual({ next: true });
    }
  });
});
