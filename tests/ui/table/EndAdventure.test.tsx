import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import type {
  EndingGateway,
  EndingOutcome,
} from '../../../src/application/campaign/play/EndingGateway';
import type { Services } from '../../../src/application/services';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { EndAdventure } from '../../../src/ui/table/EndAdventure';
import { createFakeCompendium } from '../../fakes/fakeCompendium';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeSessions } from '../../fakes/fakeSessions';

afterEach(cleanup);

function mount({
  ended = false,
  outcome = { kind: 'done', session: 1 } as EndingOutcome,
  names = ['Kaela', 'Bren'],
} = {}) {
  const given: number[] = [];
  const ending: EndingGateway = {
    read: async () => ({
      ok: true,
      value: { ended, beaten: [], party: names.map((name) => ({ name, level: 1 })) },
    }),
    end: async (_campaignId, xp) => {
      given.push(xp);
      return { ok: true, value: outcome };
    },
  };
  const onEnded = vi.fn();
  const sessions = createFakeSessions();
  const services = {
    ending,
    sessions,
    compendium: createFakeCompendium(),
    profiles: createFakeProfiles(),
  } as unknown as Services;
  render(
    <ServicesProvider services={services}>
      <EndAdventure campaignId="c1" actions={true} onEnded={onEnded} />
    </ServicesProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Terminar la aventura' }));
  return { given, sessions, onEnded };
}

test('suggests an experience that can be changed, gives it and closes the question', async () => {
  const { given, sessions, onEnded } = mount();
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText(/^Kaela y Bren recibirán/)).toBeTruthy();
  expect(dialog.getByText('Por llegar al final: 75 PX')).toBeTruthy();
  const xp = dialog.getByLabelText('PX para cada personaje') as HTMLInputElement;
  expect(xp.value).toBe('75');
  fireEvent.input(xp, { target: { value: '300' } });
  fireEvent.click(dialog.getByRole('button', { name: 'Terminar la aventura' }));
  await screen.findByText(/^Aventura terminada/);
  expect(screen.queryByRole('dialog')).toBeNull();
  expect(given).toStrictEqual([300]);
  expect(onEnded).toHaveBeenCalledTimes(1);
  expect(sessions.calls).toStrictEqual(['summarise 1 false']);
});

test('stays open with the reason when it cannot end, and leaves nothing behind when given up', async () => {
  const { given, onEnded } = mount({ outcome: { kind: 'combat_running' }, names: ['Kaela'] });
  const dialog = within(await screen.findByRole('dialog'));
  expect(dialog.getByText(/^Kaela recibirá la/)).toBeTruthy();
  fireEvent.click(dialog.getByRole('button', { name: 'Terminar la aventura' }));
  expect((await dialog.findByRole('alert')).textContent).toMatch(/combate en marcha/);
  expect(given).toStrictEqual([75]);
  expect(onEnded).not.toHaveBeenCalled();
  fireEvent.click(dialog.getByRole('button', { name: 'Seguir jugando' }));
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  expect(screen.queryByRole('alert')).toBeNull();
});

test('says it is over already with no question at all', async () => {
  mount({ ended: true });
  expect((await screen.findByRole('alert')).textContent).toMatch(/ya está terminada/);
  expect(screen.queryByRole('dialog')).toBeNull();
});
