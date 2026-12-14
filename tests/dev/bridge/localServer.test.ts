import { request as httpRequest } from 'node:http';
import { afterEach, describe, expect, test } from 'vitest';
import { LOOPBACK, listenLocal } from '../../../src/dev/bridge/localServer';

const open: { close(): Promise<void> }[] = [];
const serve = async (handle: (request: Request) => Promise<Response>) => {
  const server = await listenLocal({ host: LOOPBACK, port: 0, handle });
  open.push(server);
  return server;
};

afterEach(async () => {
  for (const server of open.splice(0)) await server.close();
});

describe('the local server', () => {
  test('only listens on the loopback interface', async () => {
    expect(LOOPBACK).toBe('127.0.0.1');
    for (const host of ['0.0.0.0', 'localhost', '::', '192.168.1.5', '']) {
      await expect(
        listenLocal({ host, port: 0, handle: async () => new Response() }),
      ).rejects.toThrow(new Error('the bridge only listens on 127.0.0.1'));
    }
  });

  test('gives the handler the method, the path, the headers and the body, and sends its answer back', async () => {
    const seen: { method: string; url: string; headers: Record<string, string>; body: string }[] =
      [];
    const server = await serve(async (request) => {
      seen.push({
        method: request.method,
        url: request.url,
        headers: Object.fromEntries(request.headers),
        body: await request.text(),
      });
      return new Response('{"hello":"you"}', {
        status: 202,
        headers: { 'Content-Type': 'application/json', 'X-Own': 'yes' },
      });
    });
    expect(server.port).toBeGreaterThan(0);
    const response = await fetch(`http://127.0.0.1:${server.port}/a/b?c=1`, {
      method: 'POST',
      headers: { 'X-Test': 'one' },
      body: '{"x":1}',
    });
    expect(response.status).toBe(202);
    expect(await response.json()).toStrictEqual({ hello: 'you' });
    expect(response.headers.get('X-Own')).toBe('yes');
    expect(seen).toHaveLength(1);
    expect(seen[0]?.method).toBe('POST');
    expect(seen[0]?.url).toBe('http://127.0.0.1/a/b?c=1');
    expect(seen[0]?.headers['x-test']).toBe('one');
    expect(seen[0]?.body).toBe('{"x":1}');
  });

  test('gives the handler the headers that came and no others', async () => {
    let names: string[] = [];
    const server = await serve(async (request) => {
      names = [...request.headers.keys()].sort();
      return new Response(null, { status: 204 });
    });
    await new Promise<void>((resolve, reject) => {
      const outgoing = httpRequest(
        {
          host: LOOPBACK,
          port: server.port,
          agent: false,
          headers: { 'X-One': '1' },
        },
        (response) => {
          response.resume();
          response.on('end', resolve);
        },
      );
      outgoing.on('error', reject);
      outgoing.end();
    });
    expect(names).toStrictEqual(['connection', 'host', 'x-one']);
  });

  test('keeps every value of a header that came twice', async () => {
    let seen: string | null = null;
    const server = await serve(async (request) => {
      seen = request.headers.get('x-dup');
      return new Response(null, { status: 204 });
    });
    await new Promise<void>((resolve, reject) => {
      const outgoing = httpRequest(
        { host: LOOPBACK, port: server.port, headers: { 'X-Dup': ['a', 'b'] } },
        (response) => {
          response.resume();
          response.on('end', resolve);
        },
      );
      outgoing.on('error', reject);
      outgoing.end();
    });
    expect(seen).toBe('a, b');
  });

  test('has no body for a HEAD either', async () => {
    let method: string | null = null;
    let body: ReadableStream | null | undefined;
    const server = await serve(async (request) => {
      method = request.method;
      body = request.body;
      return new Response(null, { status: 204 });
    });
    const response = await fetch(`http://127.0.0.1:${server.port}/`, { method: 'HEAD' });
    expect(response.status).toBe(204);
    expect(method).toBe('HEAD');
    expect(body).toBeNull();
  });

  test('has no body for a GET', async () => {
    let received: Request | null = null;
    const server = await serve(async (request) => {
      received = request;
      return new Response(null, { status: 204 });
    });
    const response = await fetch(`http://127.0.0.1:${server.port}/`);
    expect(response.status).toBe(204);
    expect((received as Request | null)?.method).toBe('GET');
    expect((received as Request | null)?.body).toBeNull();
  });

  test('answers 500 unavailable when the handler throws', async () => {
    const server = await serve(async () => {
      throw new Error('boom');
    });
    const response = await fetch(`http://127.0.0.1:${server.port}/`);
    expect(response.status).toBe(500);
    expect(response.headers.get('Content-Type')).toBe('application/json');
    expect(await response.json()).toStrictEqual({ error: 'unavailable' });
  });

  test('stops listening when it is closed', async () => {
    const server = await listenLocal({
      host: LOOPBACK,
      port: 0,
      handle: async () => new Response(null, { status: 204 }),
    });
    expect((await fetch(`http://127.0.0.1:${server.port}/`)).status).toBe(204);
    await server.close();
    await expect(fetch(`http://127.0.0.1:${server.port}/`)).rejects.toThrow();
  });

  test('closes even while a request is still waiting for its answer', async () => {
    let release: () => void = () => {};
    let arrived: () => void = () => {};
    const reached = new Promise<void>((resolve) => {
      arrived = resolve;
    });
    const server = await listenLocal({
      host: LOOPBACK,
      port: 0,
      handle: async () => {
        arrived();
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return new Response('late');
      },
    });
    const waiting = fetch(`http://127.0.0.1:${server.port}/`).catch(() => 'cut');
    await reached;
    const outcome = await Promise.race([
      server.close().then(() => 'closed'),
      new Promise((resolve) => setTimeout(() => resolve('stuck'), 3000)),
    ]);
    release();
    expect(outcome).toBe('closed');
    expect(await waiting).toBe('cut');
  });

  test('fails to start when the port is taken', async () => {
    const first = await serve(async () => new Response());
    await expect(
      listenLocal({ host: LOOPBACK, port: first.port, handle: async () => new Response() }),
    ).rejects.toThrow(/EADDRINUSE/);
  });
});
