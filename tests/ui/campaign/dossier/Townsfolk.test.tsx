import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import {
  TOWN_NEEDS_NAMES_MESSAGE,
  TOWN_NEEDS_PLACE_MESSAGE,
  TOWN_SAVED_MESSAGE,
  townErrorMessage,
  townWrittenMessage,
} from '../../../../src/application/ambient/townMessages';
import { townWriterErrorMessage } from '../../../../src/application/campaign/dossier/writerMessages';
import type { Services } from '../../../../src/application/services';
import { createContentIllustrations } from '../../../../src/infrastructure/assets/contentIllustrations';
import { Townsfolk } from '../../../../src/ui/campaign/dossier/Townsfolk';
import { ServicesProvider } from '../../../../src/ui/services/ServicesProvider';
import { MAREA, neighbour, ODO, TOWN } from '../../../domain/ambient/townFixtures';
import { createFakeCampaignStore } from '../../../fakes/fakeCampaigns';
import { createFakeWriterStore } from '../../../fakes/fakeCampaignWriter';
import { createFakeTowns } from '../../../fakes/fakeTowns';

afterEach(cleanup);

const PLACE = {
  id: 'p1',
  name: 'El mercado',
  description: 'Junto al lago',
  secret: '',
  mapId: null,
};

async function open(stored = TOWN, options: { place?: typeof PLACE; failure?: 'network' } = {}) {
  const campaigns = createFakeCampaignStore();
  const campaignId = campaigns.seedCampaign('ana', 'La mina');
  const key = `${campaignId}/p1`;
  const towns = createFakeTowns({
    stored: { [key]: stored },
    ...(options.failure ? { failure: options.failure } : {}),
  });
  const writer = createFakeWriterStore({ campaigns });
  const services = {
    towns,
    writer: writer.as('ana'),
    illustrations: createContentIllustrations(),
  } as unknown as Services;
  render(
    <ServicesProvider services={services}>
      <Townsfolk
        campaignId={campaignId}
        place={options.place ?? PLACE}
        cast={['Pip']}
        name="Lugar 1: El mercado"
      />
    </ServicesProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Vecinos de Lugar 1: El mercado' }));
  return { towns, writer, kept: () => towns.stored.get(key), campaignId };
}
const type = (field: HTMLElement, value: string) => fireEvent.input(field, { target: { value } });
const choose = (field: HTMLElement, label: string) => {
  const option = within(field).getByRole<HTMLOptionElement>('option', { name: label });
  fireEvent.change(field, { target: { value: option.value } });
};
const button = (name: string | RegExp) => screen.findByRole('button', { name });

test('the people of a place and what they talk about are shown', async () => {
  await open();
  expect(await screen.findByText(/· Pescadera/)).toBeTruthy();
  const talk = (await button('Quitar la charla 1')).closest('li') as HTMLElement;
  expect(within(talk).getByText('Odo:')).toBeTruthy();
  expect(talk.textContent).toContain('Si barres el puesto.');
});

test('somebody is added by hand, with their face and their words', async () => {
  const { kept } = await open({ people: [], talks: [] });
  fireEvent.click(await button('Añadir a alguien'));
  type(screen.getByLabelText('Nombre'), 'Tila');
  type(screen.getByLabelText('A qué se dedica'), 'Pescadera');
  choose(screen.getByLabelText('Retrato'), 'Niña');
  choose(screen.getByLabelText('Cómo se mueve'), 'Se queda en su sitio');
  type(screen.getByLabelText(/^Cómo es y qué quiere/), 'Regatea.');
  type(screen.getByLabelText(/^Lo que dice al pasar/), 'Hola.\nAdiós.');
  fireEvent.click(await button('Guardar vecinos'));
  expect(await screen.findByText(TOWN_SAVED_MESSAGE)).toBeTruthy();
  expect(kept()?.people).toMatchObject([
    {
      name: 'Tila',
      role: 'Pescadera',
      portrait: 'gente-nina',
      moves: 'stay',
      profile: 'Regatea.',
      lines: ['Hola.', 'Adiós.'],
    },
  ]);
  expect((await button('Guardar vecinos')).hasAttribute('disabled')).toBe(true);
});

test('somebody without a name is not saved', async () => {
  const { kept } = await open();
  fireEvent.click(await button('Añadir a alguien'));
  fireEvent.click(await button('Guardar vecinos'));
  expect((await screen.findByRole('alert')).textContent).toBe(TOWN_NEEDS_NAMES_MESSAGE);
  expect(kept()).toStrictEqual(TOWN);
});

test('who is taken out takes their talks', async () => {
  const { kept } = await open();
  fireEvent.click(await button('Quitar a Odo'));
  fireEvent.click(await button('Guardar vecinos'));
  await waitFor(() => expect(kept()).toStrictEqual({ people: [MAREA], talks: [] }));
});

test('a talk may go alone', async () => {
  const { kept } = await open();
  fireEvent.click(await button('Quitar la charla 1'));
  fireEvent.click(await button('Guardar vecinos'));
  await waitFor(() => expect(kept()).toStrictEqual({ people: [MAREA, ODO], talks: [] }));
});

test('the AI peoples the place, and what it writes is kept at once', async () => {
  const { kept, writer, campaignId } = await open({ people: [], talks: [] });
  choose(await screen.findByLabelText('Cuántos en total'), '5');
  fireEvent.click(await button('Poblar este lugar'));
  expect(await screen.findByText(townWrittenMessage(TOWN))).toBeTruthy();
  expect(kept()).toStrictEqual(TOWN);
  expect(writer.townRequests.map(({ request }) => request)).toStrictEqual([
    { campaignId, request: 'El mercado: Junto al lago', count: 5, people: [], cast: ['Pip'] },
  ]);
});

test('what the AI cannot write is told, and the people stay', async () => {
  const { writer, kept } = await open();
  writer.willFail('timeout');
  fireEvent.click(await button('Completar y escribir sus charlas'));
  expect((await screen.findByRole('alert')).textContent).toBe(
    townWriterErrorMessage({ ok: false, error: 'timeout' }),
  );
  expect(kept()).toStrictEqual(TOWN);
});

test('the AI is not asked about a place that says nothing', async () => {
  const { writer } = await open(TOWN, { place: { ...PLACE, name: '', description: '' } });
  fireEvent.click(await button('Completar y escribir sus charlas'));
  expect((await screen.findByRole('alert')).textContent).toBe(TOWN_NEEDS_PLACE_MESSAGE);
  expect(writer.townRequests).toHaveLength(0);
});

test('no more than twelve are added', async () => {
  await open({ people: Array.from({ length: 12 }, (_, n) => neighbour(n + 1)), talks: [] });
  await button('Quitar a Vecino 12');
  expect(screen.queryByRole('button', { name: 'Añadir a alguien' })).toBeNull();
});

test('a failure to read or to save is told', async () => {
  const broken = await open(TOWN, { failure: 'network' });
  expect((await screen.findByRole('alert')).textContent).toBe(townErrorMessage('network'));
  expect(broken.kept()).toStrictEqual(TOWN);
  cleanup();
  const { towns } = await open();
  fireEvent.click(await button('Quitar a Odo'));
  towns.failure = 'invalid';
  fireEvent.click(await button('Guardar vecinos'));
  expect((await screen.findByRole('alert')).textContent).toBe(townErrorMessage('invalid'));
  expect((await button('Guardar vecinos')).hasAttribute('disabled')).toBe(false);
});
