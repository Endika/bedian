import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import type { DossierRepository } from '../../../src/application/campaign/dossier/DossierRepository';
import { campaignErrorMessage } from '../../../src/application/campaign/messages';
import { DOSSIER_UNSAVED_MESSAGE } from '../../../src/application/catalog/messages';
import { catalog } from '../../../src/content/catalog';
import type { CatalogEntry } from '../../../src/domain/catalog/CatalogEntry';
import { CatalogCard } from '../../../src/ui/catalog/CatalogCard';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { renderApp } from '../renderApp';

afterEach(cleanup);

test('lists the catalog', () => {
  renderApp('/bedian/catalogo');
  const cards = screen.getAllByRole('article');
  expect(cards).toHaveLength(3);
  expect(cards.map((c) => within(c).getByRole('heading', { level: 2 }).textContent)).toEqual(
    catalog.map((e) => e.title),
  );
});

test('each card shows levels, duration, players and tags', () => {
  renderApp('/bedian/catalogo');
  const [crypt, , tower] = screen.getAllByRole('article') as [
    HTMLElement,
    HTMLElement,
    HTMLElement,
  ];
  expect(within(crypt).getByText('1–3')).toBeTruthy();
  expect(within(crypt).getByText('3 h')).toBeTruthy();
  expect(within(crypt).getByText('2–5 personas')).toBeTruthy();
  expect(within(crypt).getByText('muertos vivientes')).toBeTruthy();
  expect(within(tower).getByText('2,5 h')).toBeTruthy();
});

test('a range with equal ends shows one number', () => {
  const [entry] = catalog as [CatalogEntry];
  render(
    <CatalogCard
      entry={{ ...entry, levels: [3, 3], players: [4, 4] }}
      preparing={false}
      locked={false}
      error={null}
      onPrepare={() => {}}
    />,
  );
  expect(screen.getByText('3')).toBeTruthy();
  expect(screen.getByText('4 personas')).toBeTruthy();
});

test('play asks to sign in when anonymous', () => {
  renderApp('/bedian/catalogo');
  const buttons = screen.getAllByRole('link', { name: 'Jugar' });
  expect(buttons).toHaveLength(3);
  for (const button of buttons) expect(button.getAttribute('href')).toBe('/bedian/entrar');
  expect(screen.queryByText('Preparar campaña')).toBeNull();
});

async function signedIn() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  return auth;
}

const USER = 'user-ana@example.com';

function prepared(options: { dossierFailures?: number; failWith?: 'too_many' } = {}) {
  const campaignStore = createFakeCampaignStore(
    options.failWith ? { failWith: options.failWith } : {},
  );
  const dossierStore = createFakeDossierStore({ campaigns: campaignStore });
  const real = dossierStore.as(USER);
  let failures = options.dossierFailures ?? 0;
  const dossiers: DossierRepository = {
    ...real,
    save: (...args) => {
      if (failures > 0) {
        failures -= 1;
        return Promise.resolve({ ok: false, error: 'network' } as const);
      }
      return real.save(...args);
    },
  };
  return { campaigns: campaignStore.as(USER), dossiers, real };
}

const buttons = () => screen.getAllByRole('button', { name: /Preparar esta campaña|Preparando…/ });

test('with a session each card offers Preparar esta campaña', async () => {
  renderApp('/bedian/catalogo', { auth: await signedIn() });
  const all = screen.getAllByRole('button', { name: 'Preparar esta campaña' });
  expect(all).toHaveLength(3);
  for (const button of all) expect(button.getAttribute('aria-disabled')).toBeNull();
  expect(screen.queryByText('Llega pronto')).toBeNull();
  expect(screen.queryByRole('link', { name: 'Jugar' })).toBeNull();
});

test('preparing a card makes the campaign, keeps its dossier and opens it', async () => {
  const world = prepared();
  renderApp('/bedian/catalogo', { auth: await signedIn(), ...world });
  fireEvent.click(buttons()[1] as HTMLElement);
  const heading = await screen.findByRole('heading', { level: 1, name: 'Dosier' });
  expect(heading).toBeTruthy();
  const mine = await world.campaigns.listMine();
  if (!mine.ok) throw new Error('no list');
  expect(mine.value.map((c) => [c.title, c.role])).toEqual([[catalog[1]!.title, 'gm']]);
  const stored = await world.real.load(mine.value[0]!.id);
  expect(stored).toEqual({ ok: true, value: { dossier: catalog[1]!.dossier, version: 1 } });
  expect(await screen.findByRole('group', { name: 'Datos generales' })).toBeTruthy();
  expect(screen.queryByText(DOSSIER_UNSAVED_MESSAGE)).toBeNull();
});

test('while one is being prepared the others wait and nothing is made twice', async () => {
  const world = prepared();
  renderApp('/bedian/catalogo', { auth: await signedIn(), ...world });
  const [first, second] = buttons() as [HTMLElement, HTMLElement];
  fireEvent.click(first);
  expect(first.textContent).toBe('Preparando…');
  for (const button of buttons()) expect(button.getAttribute('aria-disabled')).toBe('true');
  fireEvent.click(first);
  fireEvent.click(second);
  await screen.findByRole('heading', { level: 1, name: 'Dosier' });
  const mine = await world.campaigns.listMine();
  expect(mine.ok && mine.value).toHaveLength(1);
});

test('a dossier that fails once is retried without a word', async () => {
  const world = prepared({ dossierFailures: 1 });
  renderApp('/bedian/catalogo', { auth: await signedIn(), ...world });
  fireEvent.click(buttons()[0] as HTMLElement);
  await screen.findByRole('group', { name: 'Datos generales' });
  expect(screen.queryByText(DOSSIER_UNSAVED_MESSAGE)).toBeNull();
});

test('a dossier that fails twice still opens the campaign and says so', async () => {
  const world = prepared({ dossierFailures: 2 });
  renderApp('/bedian/catalogo', { auth: await signedIn(), ...world });
  fireEvent.click(buttons()[0] as HTMLElement);
  expect(await screen.findByText(DOSSIER_UNSAVED_MESSAGE)).toBeTruthy();
  expect(screen.getByRole('heading', { level: 2, name: 'Aún no hay dosier' })).toBeTruthy();
  expect(
    (screen.getByRole('button', { name: 'Preparar desde el catálogo' }) as HTMLButtonElement)
      .disabled,
  ).toBe(false);
});

test('a campaign that cannot be made says why, keeps the focus and lets try again', async () => {
  const world = prepared({ failWith: 'too_many' });
  renderApp('/bedian/catalogo', { auth: await signedIn(), ...world });
  const button = buttons()[2] as HTMLElement;
  button.focus();
  fireEvent.click(button);
  const alert = await screen.findByRole('alert');
  expect(alert.textContent).toBe(campaignErrorMessage('too_many'));
  expect(within(screen.getAllByRole('article')[2] as HTMLElement).getByRole('alert')).toBe(alert);
  expect(document.activeElement).toBe(button);
  for (const each of buttons()) {
    expect(each.getAttribute('aria-disabled')).toBeNull();
    expect(each.textContent).toBe('Preparar esta campaña');
  }
  fireEvent.click(button);
  await waitFor(() => expect(screen.getAllByRole('alert')).toHaveLength(1));
});

test('says the adventures are examples', () => {
  renderApp('/bedian/catalogo');
  expect(screen.getByText(/Aventuras de ejemplo de Bedian/)).toBeTruthy();
});
