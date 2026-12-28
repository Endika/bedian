// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { ROLL_SECRET_COLUMNS } from '../../src/application/dice/RollMessage';
import { createServices } from '../../src/bootstrap/container';

const ORIGIN = 'https://endika.github.io';
const CONFIGURED = { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'key' };

test('google sign-in stays off without the supabase variables', () => {
  expect(createServices({ VITE_GOOGLE_AUTH: '1' }, ORIGIN).features.googleSignIn).toBe(false);
});

test('a missing url or a missing key counts as unconfigured', () => {
  expect(createServices({ VITE_SUPABASE_URL: 'http://x' }, ORIGIN).features.accounts).toBe(false);
  expect(createServices({ VITE_SUPABASE_ANON_KEY: 'k' }, ORIGIN).features.accounts).toBe(false);
  expect(
    createServices({ VITE_SUPABASE_URL: '', VITE_SUPABASE_ANON_KEY: 'k' }, ORIGIN).features
      .accounts,
  ).toBe(false);
  expect(
    createServices({ VITE_SUPABASE_URL: 'http://x', VITE_SUPABASE_ANON_KEY: '' }, ORIGIN).features
      .accounts,
  ).toBe(false);
});

test('with the variables the accounts are available', () => {
  expect(createServices(CONFIGURED, ORIGIN).features).toStrictEqual({
    accounts: true,
    googleSignIn: false,
  });
});

test('google sign-in turns on only with the value 1', () => {
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '1' }, ORIGIN).features.googleSignIn,
  ).toBe(true);
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '0' }, ORIGIN).features.googleSignIn,
  ).toBe(false);
  expect(
    createServices({ ...CONFIGURED, VITE_GOOGLE_AUTH: '' }, ORIGIN).features.googleSignIn,
  ).toBe(false);
});

test('the characters are unavailable without the variables', async () => {
  const { characters } = createServices({}, ORIGIN);
  expect(await characters.list()).toStrictEqual({ ok: false, error: 'network' });
});

test('the campaigns are unavailable without the variables', async () => {
  const { campaigns } = createServices({}, ORIGIN);
  expect(await campaigns.exportAll()).toStrictEqual({ ok: false, error: 'network' });
});

test('the campaigns are wired to the real client when configured', async () => {
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
  const { campaigns } = createServices(CONFIGURED, ORIGIN);
  expect(await campaigns.exportAll()).toStrictEqual({ ok: true, value: [] });
  vi.unstubAllGlobals();
});

test('the maps are unavailable without the variables', async () => {
  const { maps } = createServices({}, ORIGIN);
  expect(await maps.list()).toStrictEqual({ ok: false, error: 'network' });
});

test('the game log is unavailable without the variables', async () => {
  const { gameLog } = createServices({}, ORIGIN);
  expect(await gameLog.exportMine()).toStrictEqual({ ok: false, error: 'network' });
  expect(await gameLog.latest('c')).toStrictEqual({ ok: false, error: 'network' });
});

test('the game log export is requested through the export_game_events function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { gameLog } = createServices(CONFIGURED, ORIGIN);
  expect(await gameLog.exportMine()).toStrictEqual({ ok: true, value: [] });
  expect(await gameLog.exportSessions()).toStrictEqual({ ok: true, value: [] });
  expect(await gameLog.exportWear()).toStrictEqual({ ok: true, value: [] });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/rest/v1/rpc/export_game_events',
    'POST:http://localhost:54321/rest/v1/rpc/export_game_sessions',
    'POST:http://localhost:54321/rest/v1/rpc/export_character_wear',
  ]);
});

test('the dice are unavailable without the variables', async () => {
  const { dice } = createServices({}, ORIGIN);
  expect(await dice.roll({} as never)).toStrictEqual({ ok: false, error: 'network' });
  expect(await dice.reveal('r')).toStrictEqual({ ok: false, error: 'network' });
  expect(await dice.readSecret('r')).toStrictEqual({ ok: false, error: 'network' });
  expect(await dice.exportMine()).toStrictEqual({ ok: false, error: 'network' });
  expect(await dice.exportSecretsMine()).toStrictEqual({ ok: false, error: 'network' });
});

test('a reveal goes to the roll function and a secret is read from its table, with the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body ?? ''}`);
    return new Response('{"error":"forbidden"}', { status: 403 });
  });
  const { dice } = createServices(CONFIGURED, ORIGIN);
  expect(await dice.reveal('r1')).toStrictEqual({ ok: false, error: 'forbidden' });
  await dice.readSecret('r1');
  expect(await dice.exportSecretsMine()).toStrictEqual({ ok: false, error: 'unknown' });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/roll:{"action":"reveal","rollId":"r1"}',
    `GET:http://localhost:54321/rest/v1/roll_secrets?select=${encodeURIComponent(ROLL_SECRET_COLUMNS.replaceAll(' ', ''))}&roll_id=eq.r1:`,
    'POST:http://localhost:54321/rest/v1/rpc/export_roll_secrets:{}',
  ]);
});

test('the board is unavailable without the variables', async () => {
  const { board } = createServices({}, ORIGIN);
  expect(await board.move({} as never)).toStrictEqual({ ok: false, error: 'network' });
  expect(await board.door({} as never)).toStrictEqual({ ok: false, error: 'network' });
});

test('a move and a door are requested through the board function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response(
      requests.length === 1
        ? '{"error":"move_refused","reason":"corner_cut","step":1}'
        : '{"error":"door_locked"}',
      { status: 422 },
    );
  });
  const { board } = createServices(CONFIGURED, ORIGIN);
  const moved = await board.move({
    boardId: 'b',
    tokenId: 't',
    path: [{ x: 1, y: 2 }],
    version: 3,
  });
  const door = await board.door({
    boardId: 'b',
    edge: { axis: 'vertical', index: 4 },
    action: 'open',
  });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/board/move:{"boardId":"b","tokenId":"t","path":[{"x":1,"y":2}],"version":3}',
    'POST:http://localhost:54321/functions/v1/board/door:{"boardId":"b","edge":{"axis":"vertical","index":4},"action":"open"}',
  ]);
  expect(moved).toStrictEqual({ ok: false, error: 'move_refused', reason: 'corner_cut', step: 1 });
  expect(door).toStrictEqual({ ok: false, error: 'door_locked' });
});

test('the game master is unavailable without the variables', async () => {
  const { gm } = createServices({}, ORIGIN);
  expect(await gm.takeTurn({} as never)).toStrictEqual({ ok: false, error: 'not_configured' });
});

test('the assets are unavailable without the variables', async () => {
  const { assets } = createServices({}, ORIGIN);
  expect(await assets.requestUpload({} as never)).toStrictEqual({ ok: false, error: 'network' });
  expect(await assets.exportMine()).toStrictEqual({ ok: false, error: 'network' });
});

test('the files export is requested through the export_assets function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { assets } = createServices(CONFIGURED, ORIGIN);
  expect(await assets.exportMine()).toStrictEqual({ ok: true, value: [] });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual(['POST:http://localhost:54321/rest/v1/rpc/export_assets']);
});

test('the browser tools for uploads are there with and without the variables', () => {
  for (const env of [{}, CONFIGURED]) {
    const { uploads } = createServices(env, ORIGIN);
    expect(typeof uploads.encoder.decode).toBe('function');
    expect(typeof uploads.put).toBe('function');
  }
});

test('a game master and a writer given by the caller replace the function ones, and read the JWT of the client', async () => {
  const seen: (() => Promise<string | null>)[] = [];
  const functions = { invoke: async () => ({ data: { companion: 1 }, error: null }) };
  const timedOut = async () => ({ ok: false as const, error: 'timeout' as const });
  const gm = {
    takeTurn: timedOut,
    openStory: timedOut,
    tellArrival: timedOut,
    allowance: timedOut,
  };
  const writer = { draft: timedOut, draftMap: timedOut, draftTown: timedOut };
  const services = createServices(CONFIGURED, ORIGIN, (accessToken) => {
    seen.push(accessToken);
    return { gm, writer, functions };
  });
  expect(services.gm).toBe(gm);
  expect(services.writer).toBe(writer);
  // the copilot asks for its proposals through the same function
  expect(await services.copilot.ask({ campaignId: 'c', boardId: 'b' })).toStrictEqual({
    ok: false,
    error: 'unknown',
  });
  // the companions are drafted through the caller's function and saved by the database
  expect(
    await services.companions.draft({ campaignId: 'c', concept: 'x', level: 1 }),
  ).toStrictEqual({
    ok: false,
    error: 'unknown',
  });
  // the round of the table is pushed on through it too, so the bridge answers `advance`
  expect(await services.turn.advance('c')).toStrictEqual({ ok: false, error: 'unknown' });
  // and so are the summaries of a session
  expect(await services.sessions.summarise('c', 1, false)).toStrictEqual({
    ok: false,
    error: 'unknown',
  });
  expect(seen).toHaveLength(1);
  expect(await seen[0]?.()).toBeNull();
});

test('without the variables there is no game master or writer of the caller either', async () => {
  const { gm, writer, companions, copilot, turn } = createServices({}, ORIGIN, () => {
    throw new Error('must not be built');
  });
  expect(await gm.takeTurn({} as never)).toStrictEqual({ ok: false, error: 'not_configured' });
  expect(await writer.draft({} as never)).toStrictEqual({ ok: false, error: 'not_configured' });
  expect(await copilot.pending('c')).toStrictEqual({ ok: false, error: 'network' });
  expect(await turn.advance('c')).toStrictEqual({ ok: false, error: 'network' });
  expect(await writer.draftMap({} as never)).toStrictEqual({ ok: false, error: 'not_configured' });
  expect(await companions.draft({} as never)).toStrictEqual({ ok: false, error: 'not_configured' });
  expect(await companions.save('c', {} as never)).toStrictEqual({ ok: false, error: 'network' });
});

test('the seats are unavailable without the variables', async () => {
  const { seats } = createServices({}, ORIGIN);
  expect(await seats.exportMine()).toStrictEqual({ ok: false, error: 'network' });
});

test('the seats are requested through the functions of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { seats } = createServices(CONFIGURED, ORIGIN);
  const exported = await seats.exportMine();
  vi.unstubAllGlobals();
  expect(exported).toStrictEqual({ ok: true, value: [] });
  expect(requests).toStrictEqual(['POST:http://localhost:54321/rest/v1/rpc/export_seats']);
});

test('the dossiers are unavailable without the variables', async () => {
  const { dossiers } = createServices({}, ORIGIN);
  expect(await dossiers.exportMine()).toStrictEqual({ ok: false, error: 'network' });
});

test('the dossiers are requested through the functions of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { dossiers } = createServices(CONFIGURED, ORIGIN);
  const exported = await dossiers.exportMine();
  const loaded = await dossiers.load('c0000000-0000-4000-8000-000000000001');
  vi.unstubAllGlobals();
  expect(exported).toStrictEqual({ ok: true, value: [] });
  expect(loaded).toStrictEqual({ ok: true, value: null });
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/rest/v1/rpc/export_dossiers',
    'GET:http://localhost:54321/rest/v1/campaign_dossiers?select=data%2Cversion&campaign_id=eq.c0000000-0000-4000-8000-000000000001',
  ]);
});

test('the combat is requested through the combat function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return Response.json({ combat: null });
  });
  const { combat } = createServices(CONFIGURED, ORIGIN);
  const seen = await combat.view('c', 'party');
  vi.unstubAllGlobals();
  expect(seen).toStrictEqual({ ok: true, value: null });
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/combat/view:{"campaignId":"c","viewer":"party"}',
  ]);
});

test('the sessions are unavailable without the variables', async () => {
  const { sessions } = createServices({}, ORIGIN);
  expect(await sessions.start('c')).toStrictEqual({ ok: false, error: 'network' });
});

describe.each([
  ['without the variables', {}],
  ['with the variables', CONFIGURED],
])('the sounds and their settings, %s', (_, env) => {
  afterEach(() => {
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  test('are made with the audio of the browser, which starts at the first unlock', async () => {
    const created = vi.fn();
    class Context {
      state = 'running';
      sampleRate = 8;
      destination = {};
      constructor() {
        created();
      }
      createGain = () => ({ gain: { value: 0 }, connect: () => {} });
      createBuffer = () => ({ copyToChannel: () => {} });
    }
    vi.stubGlobal('AudioContext', Context);
    const { sound } = createServices(env, ORIGIN);
    sound.play('blow', 1, 0);
    expect(created).not.toHaveBeenCalled();
    await sound.unlock();
    expect(created).toHaveBeenCalledOnce();
  });

  test('are silent where the browser has no audio', async () => {
    vi.stubGlobal('AudioContext', undefined);
    const { sound } = createServices(env, ORIGIN);
    await expect(sound.unlock()).resolves.toBeUndefined();
    expect(() => sound.play('blow', 1, 0)).not.toThrow();
  });

  test('settings are kept in the storage of the device', () => {
    const { effectSettings } = createServices(env, ORIGIN);
    effectSettings.update({ volume: 0.3 });
    expect(JSON.parse(localStorage.getItem('bedian.effects.v1') ?? '{}').volume).toBe(0.3);
    expect(createServices(env, ORIGIN).effectSettings.get().volume).toBe(0.3);
  });

  test('settings still work where the device lets nothing be kept', () => {
    vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
      throw new Error('blocked');
    });
    const { effectSettings } = createServices(env, ORIGIN);
    effectSettings.update({ muted: true });
    expect(effectSettings.get().muted).toBe(true);
    vi.restoreAllMocks();
  });
});
