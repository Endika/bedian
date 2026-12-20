import { cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { accountErrorMessage } from '../../../src/application/account/messages';
import { UNCONFIGURED_MESSAGE } from '../../../src/application/auth/messages';
import { DRAFT_STORAGE_KEY } from '../../../src/application/character/wizard/draftStorage';
import { draftOf } from '../../application/board/MapRepository.contract';
import { makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { fighterCharacter } from '../../domain/character/creationFixtures';
import { createFakeAccount } from '../../fakes/fakeAccount';
import { createFakeAssetGatewayStore } from '../../fakes/fakeAssetGateway';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeCharacterStore } from '../../fakes/fakeCharacters';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeMapStore } from '../../fakes/fakeMaps';
import { renderApp } from '../renderApp';
import { ME, seatsWorld } from '../seatsWorld';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

async function openAccount(accountOptions: Parameters<typeof createFakeAccount>[0] = {}) {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const account = createFakeAccount(accountOptions);
  renderApp('/bedian/cuenta', { auth, account });
  await waitFor(() =>
    expect((screen.getByLabelText('Nombre visible') as HTMLInputElement).value).toBe(
      accountOptions.displayName ?? 'ana',
    ),
  );
  return { auth, account };
}

describe('access', () => {
  test('without accounts configured only the closed tavern message shows', () => {
    renderApp('/bedian/cuenta', { features: { accounts: false } });
    expect(screen.getByText(UNCONFIGURED_MESSAGE)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'entra primero' })).toBeNull();
    expect(screen.queryByText(/cuervos mensajeros/)).toBeNull();
  });

  test('a signed out visit is sent to sign in', () => {
    renderApp('/bedian/cuenta');
    expect(screen.getByRole('link', { name: 'entra primero' }).getAttribute('href')).toBe(
      '/bedian/entrar',
    );
    expect(screen.queryByText('Descargar mis datos')).toBeNull();
  });

  test('shows only the heading until the session is known', () => {
    const auth = { ...createFakeAuth({}), onSessionChange: () => () => {} };
    renderApp('/bedian/cuenta', { auth: auth as never });
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Tu cuenta');
    expect(screen.queryByRole('link', { name: 'entra primero' })).toBeNull();
  });

  test('a signed in visit shows the email and the visible name in the header', async () => {
    await openAccount();
    expect(screen.getByText('Has entrado como ana@example.com.')).toBeTruthy();
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    const link = [...nav.querySelectorAll('a')].find((a) => a.textContent === 'ana');
    expect(link?.getAttribute('href')).toBe('/bedian/cuenta');
    expect(link?.getAttribute('aria-current')).toBe('page');
  });

  test('the header falls back to the email when the profile cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    renderApp('/bedian/entrar', { auth, account: createFakeAccount({ failWith: 'network' }) });
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    await waitFor(() => expect(nav.textContent).toContain('ana@example.com'));
  });

  test('the header shows Entrar when nobody is signed in', () => {
    renderApp('/bedian/');
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect([...nav.querySelectorAll('a')].map((a) => a.textContent)).toContain('Entrar');
  });
});

describe('the colour of the dice', () => {
  test('shows the stored colour as chosen and the default when there is none', async () => {
    await openAccount({ dieColor: 'azure' });
    await waitFor(() =>
      expect((screen.getByLabelText('Azur') as HTMLInputElement).checked).toBe(true),
    );
    cleanup();
    await openAccount();
    expect((screen.getByLabelText('Hueso') as HTMLInputElement).checked).toBe(true);
  });

  test('has one heading and tells the whole table sees the colour', async () => {
    await openAccount();
    expect(screen.getAllByRole('heading', { name: 'Tus dados' })).toHaveLength(1);
    expect(screen.getByText('Toda la mesa verá tus tiradas con este color.')).toBeTruthy();
    expect(screen.getByRole('group', { name: 'Color de tus dados' })).toBeTruthy();
  });

  test('saves a colour of the palette, and the default as none', async () => {
    const { account } = await openAccount();
    fireEvent.click(screen.getByLabelText('Carmesí'));
    await waitFor(() => expect(account.dieColor()).toBe('crimson'));
    await waitFor(() =>
      expect((screen.getByLabelText('Carmesí') as HTMLInputElement).checked).toBe(true),
    );
    fireEvent.click(screen.getByLabelText('Hueso'));
    await waitFor(() => expect(account.dieColor()).toBeNull());
  });

  test('says so when it cannot be saved, and keeps the colour it had', async () => {
    const { account } = await openAccount();
    account.calls.length = 0;
    const failing = {
      ...account,
      updateDieColor: async () => ({ ok: false, error: 'network' }) as const,
    };
    Object.assign(account, failing);
    fireEvent.click(screen.getByLabelText('Carmesí'));
    expect(await screen.findByText(accountErrorMessage('network'))).toBeTruthy();
    expect((screen.getByLabelText('Hueso') as HTMLInputElement).checked).toBe(true);
  });
});

describe('display name', () => {
  test('limits the input to 40 characters', async () => {
    await openAccount();
    expect(screen.getByLabelText('Nombre visible').getAttribute('maxlength')).toBe('40');
  });

  test('saves a valid name and shows it in the header', async () => {
    const { account } = await openAccount();
    fireEvent.input(screen.getByLabelText('Nombre visible'), {
      target: { value: '  Ana la Fuerte ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(await screen.findByText('Tu nombre ya está en la crónica.')).toBeTruthy();
    expect(account.displayName()).toBe('Ana la Fuerte');
    const nav = screen.getByRole('navigation', { name: 'Principal' });
    expect(nav.textContent).toContain('Ana la Fuerte');
  });

  test('rejects an empty name and a name over 40 characters', async () => {
    const { account } = await openAccount();
    const input = screen.getByLabelText('Nombre visible');
    fireEvent.input(input, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByText(/escribe un nombre visible/)).toBeTruthy();
    expect(document.activeElement).toBe(input);
    fireEvent.input(input, { target: { value: 'x'.repeat(41) } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(screen.getByText(/usa 40 caracteres como máximo/)).toBeTruthy();
    expect(account.calls.filter((c) => c.startsWith('updateDisplayName'))).toStrictEqual([]);
  });

  test('shows a Spanish message when saving fails', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const account = createFakeAccount();
    const failing = {
      ...account,
      updateDisplayName: async () => ({ ok: false, error: 'unknown' }) as const,
    };
    renderApp('/bedian/cuenta', { auth, account: failing as never });
    await waitFor(() =>
      expect((screen.getByLabelText('Nombre visible') as HTMLInputElement).value).toBe('ana'),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(await screen.findByText(/algo ha fallado/)).toBeTruthy();
    expect(screen.queryByText('Tu nombre ya está en la crónica.')).toBeNull();
  });

  test('forgets the saved notice when saving again with an invalid name', async () => {
    await openAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    await screen.findByText('Tu nombre ya está en la crónica.');
    fireEvent.input(screen.getByLabelText('Nombre visible'), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Guardar nombre' }));
    expect(screen.queryByText('Tu nombre ya está en la crónica.')).toBeNull();
  });
});

describe('download my data', () => {
  const created: Blob[] = [];
  const downloads: string[] = [];
  const revoked: string[] = [];

  beforeEach(() => {
    created.length = 0;
    downloads.length = 0;
    revoked.length = 0;
    Object.assign(URL, {
      createObjectURL: (blob: Blob) => {
        created.push(blob);
        return 'blob:fake';
      },
      revokeObjectURL: (url: string) => {
        revoked.push(url);
      },
    });
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
      this: HTMLAnchorElement,
    ) {
      downloads.push(`${this.download}|${this.href}`);
    });
  });

  test('downloads a JSON file with the email and the profile', async () => {
    await openAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads).toStrictEqual(['bedian-mis-datos.json|blob:fake']));
    expect(created[0]?.type).toBe('application/json');
    expect(JSON.parse((await created[0]?.text()) ?? '')).toStrictEqual({
      userId: 'user-ana@example.com',
      email: 'ana@example.com',
      displayName: 'ana',
      createdAt: '2026-12-11T10:00:00.000Z',
      dieColor: null,
      characters: [],
      campaigns: [],
      seats: [],
      dossiers: [],
      maps: [],
      rolls: [],
      rollSecrets: [],
      assets: [],
      copilot: { proposals: [], narrations: [] },
      gameEvents: [],
      gameSessions: [],
      characterWear: [],
    });
    expect(revoked).toStrictEqual(['blob:fake']);
  });

  test('includes every character with its personality, and the unreadable ones raw', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeCharacterStore();
    const ana = store.as('ana');
    const aldara = fighterCharacter({
      id: '11111111-1111-4111-8111-111111111111',
      personality: { traits: 'Terca', ideals: 'a', bonds: 'b', flaws: 'c', relationships: 'd' },
    });
    await ana.create(aldara, 'srd-5.2');
    await ana.create(fighterCharacter({ id: '22222222-2222-4222-8222-222222222222' }), 'srd-5.2');
    store.overwrite('22222222-2222-4222-8222-222222222222', { broken: true });
    renderApp('/bedian/cuenta', { auth, characters: ana });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.characters.map((c: { id: string }) => c.id).sort()).toStrictEqual([
      '11111111-1111-4111-8111-111111111111',
      '22222222-2222-4222-8222-222222222222',
    ]);
    const mine = file.characters.find((c: { id: string }) => c.id === aldara.id);
    expect(mine.data.personality.traits).toBe('Terca');
    const broken = file.characters.find((c: { id: string }) => c.id !== aldara.id);
    expect(broken.data).toStrictEqual({ broken: true });
  });

  test('includes every map with its name, its times and its data, the unreadable ones raw', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeMapStore();
    const ana = store.as('ana');
    await ana.create(draftOf('11111111-1111-4111-8111-111111111111', { name: 'Cripta' }));
    await ana.create(draftOf('22222222-2222-4222-8222-222222222222', { name: 'Torre' }));
    store.overwrite('22222222-2222-4222-8222-222222222222', { broken: true });
    renderApp('/bedian/cuenta', { auth, maps: ana });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.maps.map((m: { name: string }) => m.name).sort()).toStrictEqual([
      'Cripta',
      'Torre',
    ]);
    const crypt = file.maps.find((m: { name: string }) => m.name === 'Cripta');
    expect(crypt.data.width).toBe(10);
    expect(crypt.createdAt).toBe(crypt.updatedAt);
    expect(crypt.schemaVersion).toBe(4);
    const broken = file.maps.find((m: { name: string }) => m.name === 'Torre');
    expect(broken.data).toStrictEqual({ broken: true });
  });

  test('does not download a partial file when the maps cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const maps = createFakeMapStore({ failWith: 'too_many' }).as('ana');
    renderApp('/bedian/cuenta', { auth, maps });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/La mapoteca está llena/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
  });

  test('does not download a partial file when the characters cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const characters = createFakeCharacterStore({ failWith: 'network' }).as('ana');
    renderApp('/bedian/cuenta', { auth, characters });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/no hay conexión/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    expect(
      (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('includes the campaigns with the own role and no ids of others', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeCampaignStore();
    const sandbox = await store.as('ana').ensureSandbox('srd-5.2');
    const joined = store.seedCampaign('ben', 'Lost Mine');
    store.addPlayer(joined, 'ana');
    store.seedCampaign('ben', 'Not for ana');
    renderApp('/bedian/cuenta', { auth, campaigns: store.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.campaigns).toStrictEqual([
      {
        id: sandbox.ok ? sandbox.value.id : '',
        title: 'Mesa de pruebas',
        profileId: 'srd-5.2',
        kind: 'sandbox',
        createdAt: '2026-12-13T10:00:00.000Z',
        playMode: 'normal',
        gmMode: 'ia',
        lines: [],
        veils: [],
        romance: false,
        distanceUnit: 'm',
        replyLength: 'breve',
        barColors: ['#c93c3c', '#3f9d57', '#3b78d4'],
        role: 'gm',
        memberCount: 1,
        ownedByYou: true,
      },
      {
        id: joined,
        title: 'Lost Mine',
        profileId: 'srd-5.2',
        kind: 'campaign',
        createdAt: '2026-12-13T10:00:01.000Z',
        playMode: 'normal',
        gmMode: 'ia',
        lines: [],
        veils: [],
        romance: false,
        distanceUnit: 'm',
        replyLength: 'breve',
        barColors: ['#c93c3c', '#3f9d57', '#3b78d4'],
        role: 'player',
        memberCount: 2,
        ownedByYou: false,
      },
    ]);
  });

  test('does not download a partial file when the campaigns cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const campaigns = createFakeCampaignStore({ failWith: 'too_many' }).as('ana');
    renderApp('/bedian/cuenta', { auth, campaigns });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/estantería de campañas está llena/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    expect(
      (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('includes the seats the person sits in, and nobody else', async () => {
    const world = await seatsWorld();
    const { id, seats } = await world.table('ben', ['player', 'player', 'ai']);
    await world.sit('ben', seats[1] as string, ME);
    await world.sit('ben', seats[0] as string, 'cai');
    renderApp('/bedian/cuenta', world.props);
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.seats).toStrictEqual([
      { campaignId: id, controller: 'player', position: 2, characters: [] },
    ]);
  });

  test('includes the dossiers of the tables the person runs, and no one else', async () => {
    const world = await seatsWorld();
    const store = createFakeDossierStore({ campaigns: world.campaigns });
    const mine = world.campaigns.seedCampaign(ME, 'La mina');
    const theirs = world.campaigns.seedCampaign('ben', 'Ajena');
    const dossier = makeDossier();
    await store.as(ME).save(mine, dossier, 0);
    await store.as('ben').save(theirs, makeDossier({ title: 'De Ben' }), 0);
    renderApp('/bedian/cuenta', { ...world.props, dossiers: store.as(ME) });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.dossiers).toStrictEqual([
      {
        campaignId: mine,
        version: 1,
        updatedAt: expect.stringMatching(/^\d{4}-\d\d-\d\dT/),
        dossier,
      },
    ]);
  });

  test('includes the proposals and narrations of the tables the person runs', async () => {
    const copilot = createFakeCopilot();
    await copilot.ask({ campaignId: 'k1', boardId: 'b1' });
    await copilot.approve({ campaignId: 'k1', proposalId: 'p1' });
    await copilot.ask({ campaignId: 'k1', boardId: 'b1' });
    renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, copilot });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.copilot.proposals.map((item: { id: string }) => item.id)).toStrictEqual(['p2']);
    expect(file.copilot.narrations.map((item: { id: string }) => item.id)).toStrictEqual(['n1']);
  });

  test('includes the events of the record of the game', async () => {
    const fake = createFakeGameLog();
    fake.mine.push({ campaign_id: 'k1', seq: 3, kind: 'message' });
    renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog: fake.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.gameEvents).toStrictEqual([{ campaign_id: 'k1', seq: 3, kind: 'message' }]);
  });

  test('includes the sessions of the tables the person runs, with both summaries', async () => {
    const fake = createFakeGameLog();
    fake.sessions.push({ campaign_id: 'k1', number: 2, summary: 'a', summary_gm: 'b' });
    renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog: fake.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.gameSessions).toStrictEqual([
      { campaign_id: 'k1', number: 2, summary: 'a', summary_gm: 'b' },
    ]);
  });

  test('includes what the characters have spent of hit dice', async () => {
    const fake = createFakeGameLog();
    fake.wear.push({ character_id: 'p1', spent_hit_dice: { '8': 2 } });
    renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog: fake.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.characterWear).toStrictEqual([{ character_id: 'p1', spent_hit_dice: { '8': 2 } }]);
  });

  test.each([
    ['network', /cuervos mensajeros/],
    ['unknown', /algo ha fallado/],
  ] as const)(
    'does not download a partial file when what was spent cannot be read (%s)',
    async (error, message) => {
      const gameLog = {
        ...createFakeGameLog().as('ana'),
        exportWear: async () => ({ ok: false, error }) as const,
      };
      renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog });
      fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(downloads).toStrictEqual([]);
    },
  );

  test.each([
    ['network', /cuervos mensajeros/],
    ['unknown', /algo ha fallado/],
  ] as const)(
    'does not download a partial file when the sessions cannot be read (%s)',
    async (error, message) => {
      const gameLog = {
        ...createFakeGameLog().as('ana'),
        exportSessions: async () => ({ ok: false, error }) as const,
      };
      renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog });
      fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(downloads).toStrictEqual([]);
    },
  );

  test.each([
    ['network', /cuervos mensajeros/],
    ['unknown', /algo ha fallado/],
  ] as const)(
    'does not download a partial file when the record of the game cannot be read (%s)',
    async (error, message) => {
      const gameLog = {
        ...createFakeGameLog().as('ana'),
        exportMine: async () => ({ ok: false, error }) as const,
      };
      renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, gameLog });
      fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(downloads).toStrictEqual([]);
    },
  );

  test.each([
    ['network', /cuervos mensajeros/],
    ['unknown', /algo ha fallado/],
  ] as const)(
    'does not download a partial file when the proposals cannot be read (%s)',
    async (error, message) => {
      const copilot = {
        ...createFakeCopilot(),
        exportMine: async () => ({ ok: false, error }) as const,
      };
      renderApp('/bedian/cuenta', { ...(await seatsWorld()).props, copilot });
      fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(downloads).toStrictEqual([]);
    },
  );

  test('does not download a partial file when the dossiers cannot be read', async () => {
    const world = await seatsWorld();
    const dossiers = {
      ...createFakeDossierStore({ campaigns: world.campaigns }).as(ME),
      exportMine: async () => ({ ok: false, error: 'network' }) as const,
    };
    renderApp('/bedian/cuenta', { ...world.props, dossiers });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/cuervos mensajeros/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    expect(
      (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('does not download a partial file when the seats cannot be read', async () => {
    const world = await seatsWorld();
    const seats = {
      ...world.props.seats,
      exportMine: async () => ({ ok: false, error: 'network' }) as const,
    };
    renderApp('/bedian/cuenta', { ...world.props, seats });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/cuervos mensajeros/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    expect(
      (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('includes the secrets of the hidden rolls the person made, and not those of anyone else', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeDiceStore();
    const campaignId = 'a0000000-0000-4000-8000-000000000001';
    store.rolls.addMember(campaignId, 'ana', 'player');
    store.rolls.addMember(campaignId, 'gina', 'gm');
    const roll = (userId: string, visibility: 'self' | 'gm', n: number) =>
      store.as(userId).roll({
        campaignId,
        spec: '1d20',
        purpose: '',
        requestKey: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        visibility,
      });
    await roll('ana', 'self', 1);
    await roll('gina', 'gm', 2);
    renderApp('/bedian/cuenta', { auth, dice: store.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.rolls.map((r: { result: unknown }) => r.result)).toStrictEqual([null]);
    expect(file.rollSecrets).toHaveLength(1);
    expect(file.rollSecrets[0].rollId).toBe(file.rolls[0].id);
    expect(file.rollSecrets[0].salt).toMatch(/^[0-9a-f]{64}$/);
  });

  test('says why the export failed when the secrets cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const real = createFakeDiceStore().as('ana');
    renderApp('/bedian/cuenta', {
      auth,
      dice: { ...real, exportSecretsMine: async () => ({ ok: false, error: 'network' }) },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/no hay conexión/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
  });

  test('includes only the rolls the person made', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeDiceStore();
    const campaignId = 'a0000000-0000-4000-8000-000000000001';
    store.rolls.addMember(campaignId, 'ana');
    store.rolls.addMember(campaignId, 'ben');
    const roll = (userId: string, n: number) =>
      store.as(userId).roll({
        campaignId,
        spec: '1d20',
        purpose: 'Sigilo',
        requestKey: `b0000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
        visibility: 'public',
      });
    await roll('ana', 1);
    await roll('ben', 2);
    renderApp('/bedian/cuenta', { auth, dice: store.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(
      file.rolls.map((r: { actorId: string; purpose: string }) => [r.actorId, r.purpose]),
    ).toStrictEqual([['ana', 'Sigilo']]);
  });

  test('lists the files the person has and nobody else’s', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const store = createFakeAssetGatewayStore();
    store.store.seed({ id: 'f1', owner_id: 'ana', bytes: 700, key: 'u/ana/f1.webp' });
    store.store.seed({ id: 'f2', owner_id: 'ben' });
    renderApp('/bedian/cuenta', { auth, assets: store.as('ana') });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    const file = JSON.parse((await created[0]?.text()) ?? '');
    expect(file.assets).toStrictEqual([
      {
        id: 'f1',
        kind: 'image',
        bytes: 700,
        width: 10,
        height: 10,
        status: 'ready',
        createdAt: '2026-12-21T10:00:00.000Z',
      },
    ]);
    expect(JSON.stringify(file)).not.toContain('u/ana');
  });

  test.each([
    ['network', /no hay conexión/],
    ['unknown', /algo ha fallado/],
  ] as const)(
    'does not download a partial file when the files cannot be read (%s)',
    async (error, message) => {
      const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
      await auth.signIn('ana@example.com', 'secret123');
      const assets = { exportMine: async () => ({ ok: false, error }) } as never;
      renderApp('/bedian/cuenta', { auth, assets });
      fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
      expect(await screen.findByText(message)).toBeTruthy();
      expect(downloads).toStrictEqual([]);
      expect(
        (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
      ).toBe(false);
    },
  );

  test('does not download a partial file when the rolls cannot be read', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const dice = {
      roll: async () => ({ ok: false, error: 'network' }),
      exportMine: async () => ({ ok: false, error: 'network' }),
    } as never;
    renderApp('/bedian/cuenta', { auth, dice });
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/no hay conexión/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    expect(
      (screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  test('disables the button while the export is pending', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    let release = () => {};
    const account = createFakeAccount();
    const slow = {
      ...account,
      exportOwnData: async () => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return account.exportOwnData();
      },
    };
    renderApp('/bedian/cuenta', { auth, account: slow as never });
    const button = screen.getByRole('button', { name: 'Descargar mis datos' }) as HTMLButtonElement;
    fireEvent.click(button);
    await waitFor(() => expect(button.disabled).toBe(true));
    release();
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  test('shows a message when the export fails and clears it on success', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const account = createFakeAccount();
    let failing = true;
    const flaky = {
      ...account,
      exportOwnData: async () =>
        failing ? ({ ok: false, error: 'network' } as const) : account.exportOwnData(),
    };
    renderApp('/bedian/cuenta', { auth, account: flaky as never });
    fireEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    expect(await screen.findByText(/no hay conexión/)).toBeTruthy();
    expect(downloads).toStrictEqual([]);
    failing = false;
    fireEvent.click(screen.getByRole('button', { name: 'Descargar mis datos' }));
    await waitFor(() => expect(downloads.length).toBe(1));
    expect(screen.queryByText(/no hay conexión/)).toBeNull();
  });
});

const MINE = 'bedian.mapDraft.v1.user-ana@example.com.11111111-1111-4111-8111-111111111111';
const THEIRS = 'bedian.mapDraft.v1.user-ben@example.com.11111111-1111-4111-8111-111111111111';

beforeEach(() => {
  localStorage.setItem(MINE, 'x');
  localStorage.setItem(THEIRS, 'x');
});

afterEach(() => localStorage.clear());

describe('delete my account', () => {
  test('stays disabled until BORRAR is typed exactly', async () => {
    await openAccount();
    const button = screen.getByRole('button', { name: 'Borrar mi cuenta' }) as HTMLButtonElement;
    const input = screen.getByLabelText('Escribe BORRAR para confirmar');
    expect(button.disabled).toBe(true);
    fireEvent.input(input, { target: { value: 'borrar' } });
    expect(button.disabled).toBe(true);
    fireEvent.input(input, { target: { value: 'BORRAR' } });
    expect(button.disabled).toBe(false);
  });

  test('deletes the account and says so', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const account = createFakeAccount({ onDeleted: () => void auth.signOut() });
    renderApp('/bedian/cuenta', { auth, account });
    fireEvent.input(screen.getByLabelText('Escribe BORRAR para confirmar'), {
      target: { value: 'BORRAR' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    expect((await screen.findByRole('status')).textContent).toBe(
      'Tu cuenta y tu perfil se han borrado.',
    );
    expect(account.calls).toContain('deleteOwnAccount');
    expect(screen.queryByLabelText('Nombre visible')).toBeNull();
    expect(localStorage.getItem(MINE)).toBeNull();
    expect(localStorage.getItem(THEIRS)).toBe('x');
  });

  test('keeps the account and shows a message when deleting fails', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const failing = {
      ...createFakeAccount(),
      deleteOwnAccount: async () => ({ ok: false, error: 'unknown' }) as const,
    };
    renderApp('/bedian/cuenta', { auth, account: failing as never });
    fireEvent.input(screen.getByLabelText('Escribe BORRAR para confirmar'), {
      target: { value: 'BORRAR' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    expect(await screen.findByText(/algo ha fallado/)).toBeTruthy();
    expect(screen.getByLabelText('Nombre visible')).toBeTruthy();
    expect(localStorage.getItem(MINE)).toBe('x');
  });
});

test('signing out leaves the account page', async () => {
  const { auth } = await openAccount();
  fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
  expect(await screen.findByRole('link', { name: 'entra primero' })).toBeTruthy();
  expect(auth.calls).toContain('signOut');
  expect(localStorage.getItem(MINE)).toBeNull();
  expect(localStorage.getItem(THEIRS)).toBe('x');
});

describe('the draft of a character in the making', () => {
  const stored = () => localStorage.getItem(DRAFT_STORAGE_KEY);

  beforeEach(() => {
    localStorage.setItem(DRAFT_STORAGE_KEY, '{"draft":true}');
  });

  test('is thrown away when the person signs out', async () => {
    await openAccount();
    fireEvent.click(screen.getByRole('button', { name: 'Salir' }));
    await screen.findByRole('link', { name: 'entra primero' });
    expect(stored()).toBeNull();
  });

  test('is thrown away when the account is deleted', async () => {
    const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
    await auth.signIn('ana@example.com', 'secret123');
    const account = createFakeAccount({ onDeleted: () => void auth.signOut() });
    renderApp('/bedian/cuenta', { auth, account });
    fireEvent.input(screen.getByLabelText('Escribe BORRAR para confirmar'), {
      target: { value: 'BORRAR' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Borrar mi cuenta' }));
    await screen.findByText('Tu cuenta y tu perfil se han borrado.');
    expect(stored()).toBeNull();
  });

  test('stays while the session is the same', async () => {
    await openAccount();
    expect(stored()).toBe('{"draft":true}');
  });
});

describe('change password', () => {
  function change(password: string, confirmation: string) {
    fireEvent.input(screen.getByLabelText('Nueva contraseña'), { target: { value: password } });
    fireEvent.input(screen.getByLabelText('Repite la contraseña'), {
      target: { value: confirmation },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Cambiar contraseña' }));
  }

  test('has its own section card', async () => {
    await openAccount();
    expect(screen.getByRole('heading', { level: 2, name: 'Cambiar contraseña' })).toBeTruthy();
  });

  test('saves a new password, confirms and empties the fields', async () => {
    const { auth } = await openAccount();
    change('new-secret1', 'new-secret1');
    await screen.findByText('Contraseña cambiada.');
    expect(auth.passwordOf('ana@example.com')).toBe('new-secret1');
    expect((screen.getByLabelText('Nueva contraseña') as HTMLInputElement).value).toBe('');
    expect((screen.getByLabelText('Repite la contraseña') as HTMLInputElement).value).toBe('');
  });

  test('a second attempt hides the earlier confirmation', async () => {
    await openAccount();
    change('new-secret1', 'new-secret1');
    await screen.findByText('Contraseña cambiada.');
    change('new-secret1', 'other-secret');
    expect(screen.queryByText('Contraseña cambiada.')).toBeNull();
    expect(screen.getByText(/no coinciden/)).toBeTruthy();
  });

  test('refuses the current password', async () => {
    await openAccount();
    change('secret123', 'secret123');
    expect(await screen.findByText('Esa ya era tu contraseña: elige una distinta.')).toBeTruthy();
  });

  test('shows nothing when accounts are not configured', () => {
    renderApp('/bedian/cuenta', { features: { accounts: false } });
    expect(screen.queryByLabelText('Nueva contraseña')).toBeNull();
  });
});
