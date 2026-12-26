import { cleanup, fireEvent, screen, within } from '@testing-library/preact';
import { afterEach, beforeEach, vi } from 'vitest';
import {
  type DossierRepository,
  NO_DOSSIER_VERSION,
} from '../../../src/application/campaign/dossier/DossierRepository';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { SECTIONS, sectionId } from '../../../src/ui/campaign/dossier/sections';
import { makeDossier as fixture } from '../../domain/campaign/dossier/dossierFixtures';
import { createFakeAuth } from '../../fakes/fakeAuth';
import { createFakeCampaignStore } from '../../fakes/fakeCampaigns';
import { createFakeDossierStore } from '../../fakes/fakeDossiers';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';

export const USER = 'user-ana@example.com';

/** The fixture with a `where` that names no place, so that opening it links nothing and it opens clean. */
export const makeDossier = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    encounters: [{ ...fixture().encounters[0]!, notes: 'Al fondo de la mina' }],
    ...overrides,
  });

/** One from before the links, with a creature named as the compendium does. */
export const legacy = (overrides: Partial<Dossier> = {}): Dossier =>
  fixture({
    encounters: [{ ...fixture().encounters[0]!, foes: '3 × Goblin' }],
    ...overrides,
  });

export async function seat() {
  const auth = createFakeAuth({ 'ana@example.com': 'secret123' });
  await auth.signIn('ana@example.com', 'secret123');
  const store = createFakeCampaignStore();
  const dossierStore = createFakeDossierStore({ campaigns: store });
  const id = store.seedCampaign(USER, 'La mina');
  return {
    auth,
    store,
    dossierStore,
    id,
    campaigns: store.as(USER),
    dossiers: dossierStore.as(USER),
  };
}

export type Seat = Awaited<ReturnType<typeof seat>>;

export const pathOf = (id: string) => `/bedian/campanas/${id}/dosier`;

export async function open(
  seated: Seat,
  dossiers: DossierRepository = seated.dossiers,
  more: Parameters<typeof renderApp>[1] = {},
) {
  renderApp(pathOf(seated.id), {
    auth: seated.auth,
    campaigns: seated.campaigns,
    dossiers,
    ...more,
  });
}

export async function openWith(dossier: Dossier | null) {
  const seated = await seat();
  if (dossier) await seated.dossiers.save(seated.id, dossier, NO_DOSSIER_VERSION);
  await open(seated);
  return seated;
}

const general = () => within(document.querySelector('.dossier-general') as HTMLElement);

export const ready = () => screen.findByRole('group', { name: 'Datos generales' });

export const field = (name: string | RegExp) => general().getByLabelText(name) as HTMLInputElement;

export const type = (name: string | RegExp, value: string) =>
  fireEvent.input(field(name), { target: { value } });

const cardSection = (heading: string) => {
  const noun = heading.split(' ')[0]!.toLowerCase();
  return SECTIONS.find((spec) => spec.noun.toLowerCase() === noun)!;
};

/** The group of an item, opening its card first when it is shut. */
export const card = (name: string | RegExp): HTMLElement => {
  const found = screen.queryAllByRole('group', { name });
  if (found.length === 1) return found[0]!;
  const text = typeof name === 'string' ? name : name.source.replace(/[\\^$]/g, '');
  const match = /^(\S+) (\d+)/.exec(text)!;
  const spec = cardSection(match[1]!);
  const list = document.querySelector(`#${sectionId(spec.key)}`)!.closest('details')!;
  const heads = list.querySelectorAll<HTMLElement>('.dossier-card-head');
  const head = heads[Number(match[2]) - 1]!;
  if (head.getAttribute('aria-expanded') !== 'true') fireEvent.click(head);
  return screen.getByRole('group', { name });
};

export const itemField = (group: string, name: string) =>
  within(card(group)).getByLabelText(name) as HTMLInputElement;

export const typeIn = (group: string, name: string, value: string) =>
  fireEvent.input(itemField(group, name), { target: { value } });

export const press = (name: string) => {
  const own = /^(?:Subir|Bajar|Quitar) (.+)/.exec(name);
  if (own && !screen.queryByRole('button', { name })) card(own[1]!);
  fireEvent.click(screen.getByRole('button', { name }));
  if (name === 'Guardar') screen.queryByRole('button', { name: 'Guardar igualmente' })?.click();
};

export const section = (name: string) =>
  screen.getByRole('heading', { level: 2, name: new RegExp(`^${name}`) }).closest('details')!;

export const showSection = (name: string) => {
  const details = section(name);
  details.open = true;
  fireEvent(details, new Event('toggle'));
  return details;
};

export const saveOff = () =>
  screen.getByRole('button', { name: 'Guardar' }).getAttribute('aria-disabled') === 'true';

export const saved = async (seated: Seat) => {
  const result = await seated.dossiers.load(seated.id);
  if (!result.ok) throw new Error('no load');
  return result.value;
};

export function onTheDossierPage() {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      recordingContext() as never,
    );
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    localStorage.clear();
    vi.unstubAllGlobals();
  });
}
