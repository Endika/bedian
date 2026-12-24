import { act, cleanup, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { BEAT_MS, type BoardTown } from '../../../src/application/ambient/chatter';
import { MAREA, ODO, TOWN } from '../../domain/ambient/townFixtures';
import { openMap } from '../../domain/board/moveFixtures';
import { createFakeTowns } from '../../fakes/fakeTowns';
import { boardToken } from '../../server/board/boardFixtures';
import { recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ON_BOARD: BoardTown = {
  people: [
    { id: MAREA.id, portrait: 'gente-pescador', lines: [] },
    { id: ODO.id, portrait: null, lines: [] },
  ],
  talks: TOWN.talks,
};
const loaded: string[] = [];

class FakeImage {
  onload: (() => void) | null = null;
  set src(address: string) {
    loaded.push(address);
  }
}

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  localStorage.clear();
  loaded.length = 0;
  vi.useFakeTimers({ shouldAdvanceTime: true, now: 0 });
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(
    () => recordingContext() as never,
  );
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function table(people = [MAREA, ODO]) {
  const world = await tableWorld('gm', [
    { id: A, name: 'El mercado', map: { ...openMap(8, 8), fog: false } },
  ]);
  const { store } = world.fakes.get(A) as NonNullable<ReturnType<typeof world.fakes.get>>;
  store.board.tokens.push(
    ...people.map(({ id, name }, index) =>
      boardToken({
        id: `a0000000-0000-4000-8000-00000000010${index}`,
        side: 'ambient',
        ownerId: null,
        x: 2 + 3 * index,
        y: 6,
        label: name,
        ambientScript: id,
        visibleToParty: true,
      }),
    ),
  );
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    towns: createFakeTowns({ stored: { [`${world.campaignId}/p1`]: TOWN }, onBoard: ON_BOARD }),
  });
  await screen.findByRole('application');
}
const bubbles = () =>
  [...document.querySelectorAll('.speech-bubble')].map((bubble) => bubble.textContent);

const later = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

/** Goes on until the first line of the next round of talk. */
const untilRound = () => later(10 * BEAT_MS - (Date.now() % (10 * BEAT_MS)) + 50);

test('the people of the place talk to each other over their tokens, and wear their faces', async () => {
  await table();
  await waitFor(() =>
    expect(loaded.some((address) => address.includes('gente-pescador'))).toBe(true),
  );
  await untilRound();
  expect(bubbles()).toStrictEqual(['¿Me guardas la cabeza?']);
  await later(BEAT_MS);
  expect(bubbles()).toStrictEqual(['Si barres el puesto.']);
  await later(2 * BEAT_MS);
  expect(bubbles()).toStrictEqual([]);
});

test('with nobody of a place on the board nothing is said', async () => {
  await table([]);
  await untilRound();
  expect(bubbles()).toStrictEqual([]);
});

test('the game master is offered those who are not on the board', async () => {
  await table([MAREA]);
  const people = await screen.findByRole('region', { name: 'Vecinos' });
  expect(within(people).getByText('Mozo de cuadra')).toBeTruthy();
  expect(within(people).queryByText('Marea')).toBeNull();
  within(people).getByRole('button', { name: 'Colocar a Odo' });
});
