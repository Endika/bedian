import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { stockUrl } from '../../../src/application/assets/portraitFace';
import type { DieFrame } from '../../../src/application/dice/dieScene';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { createFakeAccount } from '../../fakes/fakeAccount';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { tableWorld, USER } from './tableWorld';

const drawn: (readonly DieFrame[])[] = [];

vi.mock('../../../src/ui/dice/three/createThreeDie', () => ({
  createThreeDie: async () => ({
    draw: (frames: readonly DieFrame[]) => void drawn.push(frames),
    resize: () => {},
    dispose: () => {},
  }),
}));

const A = 'b0000000-0000-4000-8000-00000000000a';
const KEY = 'b0000000-0000-4000-8000-0000000000a1';

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  #src = '';
  get src() {
    return this.#src;
  }
  set src(address: string) {
    this.#src = address;
    queueMicrotask(() => this.onload?.());
  }
}

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  drawn.length = 0;
  localStorage.clear();
  const ctx: Call = recordingContext() as never;
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} })),
  );
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const refresh = () =>
  act(async () => {
    document.dispatchEvent(new Event('visibilitychange'));
  });

async function sit(
  ownColor: string | null,
  role: 'gm' | 'player' = 'player',
  own: Partial<BoardToken> = {},
) {
  const world = await tableWorld(role, [{ id: A, name: 'La cripta' }]);
  Object.assign(world.fakes.get(A)?.store.board.tokens[0] as BoardToken, own);
  const diceStore = createFakeDiceStore();
  diceStore.rolls.addMember(world.campaignId, USER, role);
  diceStore.rolls.addMember(world.campaignId, 'pau', 'gm');
  diceStore.setDieColor(USER, 'rose');
  diceStore.setDieColor('pau', 'azure');
  diceStore.setDieColor('ghost', 'gold');
  renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
    auth: world.auth,
    campaigns: world.campaignStore.as(USER),
    board: world.gateway,
    seats: world.seats,
    dice: diceStore.as(USER),
    account: createFakeAccount({ dieColor: ownColor }),
  });
  await screen.findByRole('application', { name: /^Tablero La cripta/ });
  return { world, diceStore };
}

const colorsDrawn = () => new Set(drawn.flatMap((frames) => frames.map((frame) => frame.color)));

describe('the colour of the die on the board', () => {
  test('a roll of someone else is thrown in the colour they chose', async () => {
    const { world, diceStore } = await sit(null);
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await diceStore.as('pau').roll({
      campaignId: world.campaignId,
      spec: '1d6',
      purpose: '',
      requestKey: KEY,
      visibility: 'public',
    });
    await refresh();
    await waitFor(() => expect(drawn.length).toBeGreaterThan(0));
    expect(colorsDrawn()).toEqual(new Set(['azure']));
  });

  test('the own die is thrown in the colour of the own profile, and shakes in it while waiting', async () => {
    await sit('crimson');
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(drawn.length).toBeGreaterThan(0));
    await waitFor(() => expect(colorsDrawn().has('crimson')).toBe(true));
    expect(colorsDrawn().has('rose')).toBe(false);
  });

  test('a person who chose no colour, or the AI, rolls the default die', async () => {
    const { world, diceStore } = await sit(null);
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    diceStore.rolls.addMember(world.campaignId, 'lia', 'player');
    await diceStore.as('lia').roll({
      campaignId: world.campaignId,
      spec: '1d6',
      purpose: '',
      requestKey: KEY,
      visibility: 'public',
    });
    await refresh();
    await waitFor(() => expect(drawn.length).toBeGreaterThan(0));
    expect(colorsDrawn()).toEqual(new Set(['bone']));
  });

  test('a roll of the AI companion is the default die, whoever its row names', async () => {
    const { world, diceStore } = await sit(null);
    await waitFor(() => expect(document.querySelectorAll('.roll-card')).toHaveLength(0));
    await diceStore.as('pau').roll({
      campaignId: world.campaignId,
      spec: '1d6',
      purpose: '',
      requestKey: KEY,
      visibility: 'public',
    });
    const row = diceStore.rolls.rows[0];
    if (!row) throw new Error('no row');
    Object.assign(row, { source: 'ai' });
    await refresh();
    await waitFor(() => expect(drawn.length).toBeGreaterThan(0));
    expect(colorsDrawn()).toEqual(new Set(['bone']));
  });
});

describe('the piece beside the die', () => {
  const cover = { label: 'Mercader', side: 'neutral', portrait: 'mercader' } as const;
  test.each([
    ['its picture', 'player', { defaultPortrait: 'elfo' }, 'elfo'],
    [
      'that of its disguise, also for the game master',
      'gm',
      { defaultPortrait: 'elfo', cover },
      'mercader',
    ],
  ] as const)('shows %s', async (_, role, own, name) => {
    await sit(null, role, own);
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(document.querySelector('.die-token img')?.getAttribute('src')).toBe(stockUrl(name)),
    );
  });
});
