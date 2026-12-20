import { cleanup, fireEvent, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { GameLogGateway } from '../../../src/application/gamelog/GameLogGateway';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { AskForRest } from '../../../src/ui/table/AskForRest';
import { createFakeGameLog } from '../../fakes/fakeGameLog';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

afterEach(cleanup);

function mount(gameLog?: GameLogGateway) {
  const fake = createFakeGameLog();
  fake.seat(CAMPAIGN, 'ana');
  render(
    <ServicesProvider services={{ gameLog: gameLog ?? fake.as('ana') } as unknown as Services}>
      <AskForRest campaignId={CAMPAIGN} />
    </ServicesProvider>,
  );
  return fake;
}

const open = () => fireEvent.click(screen.getByRole('button', { name: 'Pedir un descanso' }));

describe('asking the table for a rest', () => {
  test('sends nothing until a kind is chosen, and the button grants nothing', () => {
    const fake = mount();
    expect(screen.queryByRole('button', { name: 'Descanso largo' })).toBeNull();
    open();
    const asking = within(screen.getByRole('group', { name: 'Pedir un descanso' }));
    expect(asking.getByRole('button', { name: 'Descanso corto' })).toBeTruthy();
    expect(asking.getByRole('button', { name: 'Descanso largo' })).toBeTruthy();
    expect(fake.store.rows).toStrictEqual([]);
  });

  test.each([
    ['Descanso largo', 'propone un descanso largo'],
    ['Descanso corto', 'propone un descanso corto'],
  ])(
    '%s is one more action in the chat, and says it is for the master to decide',
    async (label, text) => {
      const fake = mount();
      open();
      fireEvent.click(screen.getByRole('button', { name: label }));
      expect(
        await screen.findByText(
          'Petición enviada en el chat. El descanso solo se hace si el máster lo concede.',
        ),
      ).toBeTruthy();
      expect(fake.store.rows).toHaveLength(1);
      expect(fake.store.rows[0]).toMatchObject({
        kind: 'message',
        body: { style: 'action', text },
      });
      expect(screen.getByRole('button', { name: 'Pedir un descanso' })).toBeTruthy();
    },
  );

  test('can be given up, and sends nothing', () => {
    const fake = mount();
    open();
    fireEvent.click(screen.getByRole('button', { name: 'No pedirlo' }));
    expect(screen.getByRole('button', { name: 'Pedir un descanso' })).toBeTruthy();
    expect(fake.store.rows).toStrictEqual([]);
  });

  test('says why it could not, and asks again with the same key so that it is written once', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const real = fake.as('ana');
    const keys: string[] = [];
    let fail = true;
    mount({
      ...real,
      say: async (request) => {
        keys.push(request.requestKey);
        return fail ? { ok: false, error: 'network' } : real.say(request);
      },
    });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Descanso largo' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.queryByText(/Petición enviada/)).toBeNull();
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Descanso largo' }));
    expect(await screen.findByText(/Petición enviada/)).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(keys).toHaveLength(2);
    expect(keys[1]).toBe(keys[0]);
  });

  test('uses another key for another kind, and waits while a request is on its way', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const real = fake.as('ana');
    const keys: string[] = [];
    let release: () => void = () => {};
    mount({
      ...real,
      say: async (request) => {
        keys.push(request.requestKey);
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return { ok: false, error: 'network' };
      },
    });
    open();
    fireEvent.click(screen.getByRole('button', { name: 'Descanso largo' }));
    expect(screen.getAllByRole('button', { name: 'Pidiéndolo…' })[0]).toHaveProperty(
      'disabled',
      true,
    );
    release();
    await screen.findByRole('alert');
    fireEvent.click(screen.getByRole('button', { name: 'Descanso corto' }));
    release();
    await screen.findByRole('alert');
    expect(keys).toHaveLength(2);
    expect(keys[1]).not.toBe(keys[0]);
  });
});
