// @vitest-environment jsdom
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createServices } from '../../src/bootstrap/container';

const ORIGIN = 'https://endika.github.io';
const CONFIGURED = { VITE_SUPABASE_URL: 'http://localhost:54321', VITE_SUPABASE_ANON_KEY: 'key' };

test('without variables the services are unavailable and say so', async () => {
  const services = createServices({}, ORIGIN);
  expect(services.features).toStrictEqual({ accounts: false, googleSignIn: false });
  expect(await services.auth.signIn('a', 'b')).toStrictEqual({ ok: false, error: 'network' });
});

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

test('the supabase auth gateway is wired to the real client', () => {
  const { auth } = createServices(CONFIGURED, ORIGIN);
  const seen: unknown[] = [];
  const stop = auth.onSessionChange((s) => seen.push(s));
  expect(typeof stop).toBe('function');
  stop();
});

test('the characters are unavailable without the variables', async () => {
  const { characters } = createServices({}, ORIGIN);
  expect(await characters.list()).toStrictEqual({ ok: false, error: 'network' });
});

test('the characters are wired to the real client when configured', async () => {
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
  const { characters } = createServices(CONFIGURED, ORIGIN);
  expect(await characters.list()).toStrictEqual({
    ok: true,
    value: { characters: [], unreadableIds: [] },
  });
  vi.unstubAllGlobals();
});

test('the campaigns are unavailable without the variables', async () => {
  const { campaigns } = createServices({}, ORIGIN);
  expect(await campaigns.exportAll()).toStrictEqual({ ok: false, error: 'network' });
});

test('the campaigns export is requested through the export_campaigns function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { campaigns } = createServices(CONFIGURED, ORIGIN);
  await campaigns.exportAll();
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual(['POST:http://localhost:54321/rest/v1/rpc/export_campaigns']);
});

test('the campaigns are wired to the real client when configured', async () => {
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
  const { campaigns } = createServices(CONFIGURED, ORIGIN);
  expect(await campaigns.exportAll()).toStrictEqual({ ok: true, value: [] });
  vi.unstubAllGlobals();
});

test('the sandbox is requested through the ensure_sandbox function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{}', { status: 400 });
  });
  const { campaigns } = createServices(CONFIGURED, ORIGIN);
  await campaigns.ensureSandbox('srd-5.2');
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/rest/v1/rpc/ensure_sandbox:{"p_profile_id":"srd-5.2"}',
  ]);
});

test('the maps are unavailable without the variables', async () => {
  const { maps } = createServices({}, ORIGIN);
  expect(await maps.list()).toStrictEqual({ ok: false, error: 'network' });
});

test('the maps are wired to the real client when configured', async () => {
  vi.stubGlobal('fetch', async () => new Response('[]', { status: 200 }));
  const { maps } = createServices(CONFIGURED, ORIGIN);
  expect(await maps.list()).toStrictEqual({ ok: true, value: { maps: [], unreadableIds: [] } });
  vi.unstubAllGlobals();
});

test('the game log is unavailable without the variables', async () => {
  const { gameLog } = createServices({}, ORIGIN);
  expect(await gameLog.exportMine()).toStrictEqual({ ok: false, error: 'network' });
  expect(await gameLog.latest('c')).toStrictEqual({ ok: false, error: 'network' });
});

test('a message goes to the table function and the record is read from its table, with the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return String(input).includes('/functions/')
      ? new Response('{"error":"not_member"}', { status: 403 })
      : new Response('[]', { status: 200 });
  });
  const { gameLog } = createServices(CONFIGURED, ORIGIN);
  const request = { campaignId: 'c', requestKey: 'k', style: 'ooc', text: 'x' } as const;
  expect(await gameLog.say(request)).toStrictEqual({ ok: false, error: 'not_member' });
  expect(await gameLog.latest('c')).toStrictEqual({
    ok: true,
    value: { events: [], older: null, newest: null },
  });
  vi.unstubAllGlobals();
  expect(requests[0]).toBe('POST:http://localhost:54321/functions/v1/table');
  expect(requests[1]).toMatch(/^GET:http:\/\/localhost:54321\/rest\/v1\/game_events\?select=seq/);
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

test('a roll is requested through the roll function of the real client and its refusals are read', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"not_member"}', { status: 403 });
  });
  const { dice } = createServices(CONFIGURED, ORIGIN);
  const reply = await dice.roll({
    campaignId: 'c',
    spec: '1d6',
    purpose: 'p',
    requestKey: 'k',
    visibility: 'self',
  });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/roll:{"campaignId":"c","spec":"1d6","purpose":"p","requestKey":"k","visibility":"self"}',
  ]);
  expect(reply).toStrictEqual({ ok: false, error: 'not_member' });
});

test('a roll without a connection is a network error through the real client', async () => {
  vi.stubGlobal('fetch', async () => {
    throw new TypeError('Failed to fetch');
  });
  const { dice } = createServices(CONFIGURED, ORIGIN);
  const reply = await dice.roll({
    campaignId: 'c',
    spec: '1d6',
    purpose: '',
    requestKey: 'k',
    visibility: 'public',
  });
  vi.unstubAllGlobals();
  expect(reply).toStrictEqual({ ok: false, error: 'network' });
});

test('the rolls export is requested through the export_rolls function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}`);
    return new Response('[]', { status: 200 });
  });
  const { dice } = createServices(CONFIGURED, ORIGIN);
  expect(await dice.exportMine()).toStrictEqual({ ok: true, value: [] });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual(['POST:http://localhost:54321/rest/v1/rpc/export_rolls']);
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
    expect.stringMatching(
      /^GET:http:\/\/localhost:54321\/rest\/v1\/roll_secrets\?select=\*&roll_id=eq\.r1:$/,
    ),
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

test('a turn is requested through the gm function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"out_of_budget","scope":"daily"}', { status: 429 });
  });
  const { gm } = createServices(CONFIGURED, ORIGIN);
  const turn = await gm.takeTurn({ campaignId: 'c', boardId: 'b', input: 'Entramos.' });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/gm:{"campaignId":"c","boardId":"b","input":"Entramos."}',
  ]);
  expect(turn).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'daily' });
});

test('the assets are unavailable without the variables', async () => {
  const { assets } = createServices({}, ORIGIN);
  expect(await assets.requestUpload({} as never)).toStrictEqual({ ok: false, error: 'network' });
  expect(await assets.exportMine()).toStrictEqual({ ok: false, error: 'network' });
});

test('an upload is requested through the assets function of the real client and its refusals are read', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"quota_exceeded"}', { status: 409 });
  });
  const { assets } = createServices(CONFIGURED, ORIGIN);
  const reply = await assets.requestUpload({
    kind: 'image',
    type: 'image/webp',
    bytes: 5,
    width: 2,
    height: 3,
  });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/assets/upload-url:{"kind":"image","type":"image/webp","bytes":5,"width":2,"height":3}',
  ]);
  expect(reply).toStrictEqual({ ok: false, error: 'quota_exceeded' });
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

test('the compendium reads the SRD content whether or not the accounts are configured', async () => {
  for (const env of [{}, CONFIGURED]) {
    const { compendium } = createServices(env, ORIGIN);
    expect(compendium.counts().spells).toBe(339);
    expect((await compendium.feats()).length).toBe(17);
  }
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
  const gm = { takeTurn: timedOut, openStory: timedOut };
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

test('a companion is requested through the gm function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"invalid_draft"}', { status: 502 });
  });
  const { companions } = createServices(CONFIGURED, ORIGIN);
  const draft = await companions.draft({ campaignId: 'c', concept: 'Una clériga.', level: 3 });
  expect(draft).toStrictEqual({ ok: false, error: 'invalid_draft' });
  expect(requests).toHaveLength(1);
  expect(requests[0]).toContain('/functions/v1/gm');
  expect(requests[0]).toContain('"action":"draft-companion"');
});

test('a map is requested through the gm function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"invalid_draft"}', { status: 502 });
  });
  const { writer } = createServices(CONFIGURED, ORIGIN);
  const drawn = await writer.draftMap({ campaignId: 'c', request: 'Una cripta.' });
  vi.unstubAllGlobals();
  expect(drawn).toStrictEqual({ ok: false, error: 'invalid_draft' });
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/gm:{"action":"draft-map","campaignId":"c","request":"Una cripta."}',
  ]);
});

test('a dossier is requested through the gm function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"invalid_draft"}', { status: 502 });
  });
  const { writer } = createServices(CONFIGURED, ORIGIN);
  const draft = await writer.draft({
    campaignId: 'c',
    request: 'Un pantano.',
    players: { count: 1, levels: [1] },
  });
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/gm:{"action":"draft-dossier","campaignId":"c","request":"Un pantano.","players":{"count":1,"levels":[1]}}',
  ]);
  expect(draft).toStrictEqual({ ok: false, error: 'invalid_draft' });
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

test('movement is priced by the SRD mechanics, configured or not', async () => {
  const { srdMovement } = await import('../../src/domain/mechanics/srd/srdMovement');
  expect(createServices({}, ORIGIN).movement).toBe(srdMovement);
  expect(createServices(CONFIGURED, ORIGIN).movement).toBe(srdMovement);
});

test('the sessions are unavailable without the variables', async () => {
  const { sessions } = createServices({}, ORIGIN);
  expect(await sessions.start('c')).toStrictEqual({ ok: false, error: 'network' });
});

test('a session is started through the session_start function of the real client and its refusal is read', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"code":"42501"}', { status: 403 });
  });
  const { sessions } = createServices(CONFIGURED, ORIGIN);
  const started = await sessions.start('c');
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/rest/v1/rpc/session_start:{"p_campaign":"c"}',
  ]);
  expect(started).toStrictEqual({ ok: false, error: 'forbidden' });
});

test('the summaries of a session are requested through the gm function of the real client', async () => {
  const requests: string[] = [];
  vi.stubGlobal('fetch', async (input: Request | string | URL, init?: RequestInit) => {
    requests.push(`${init?.method}:${String(input)}:${init?.body}`);
    return new Response('{"error":"not_found"}', { status: 404 });
  });
  const { sessions } = createServices(CONFIGURED, ORIGIN);
  const asked = await sessions.summarise('c', 2, true);
  vi.unstubAllGlobals();
  expect(requests).toStrictEqual([
    'POST:http://localhost:54321/functions/v1/gm:{"action":"summarise-session","campaignId":"c","number":2,"retry":true}',
  ]);
  expect(asked).toStrictEqual({ ok: false, error: 'not_found' });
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
