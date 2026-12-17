import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { PublishedNarration } from '../../../src/application/ai/proposals';
import { MAX_BUBBLE_CHARS } from '../../../src/application/board/table/speechBubbles';
import type { MessageStyle } from '../../../src/domain/gamelog/message';
import { openMap, withWall } from '../../domain/board/moveFixtures';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { type Call, recordingContext } from '../maps/fakeContext';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ORCO = 'a0000000-0000-4000-8000-0000000000f1';
const cripta = { id: A, name: 'La cripta' };

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  set src(_: string) {
    queueMicrotask(() => this.onload?.());
  }
}

vi.setConfig({ testTimeout: 20_000 });

beforeEach(() => {
  localStorage.clear();
  const ctx: Call = recordingContext() as never;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('Image', FakeImage);
  vi.spyOn(HTMLElement.prototype, 'setPointerCapture').mockImplementation(() => {});
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => ctx as never);
  vi.spyOn(Element.prototype, 'clientWidth', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(600);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const narration = (id: string, speech: string[], speakerId = ORCO): PublishedNarration => ({
  id,
  blocks: [
    { kind: 'narration', text: 'La puerta cruje.' },
    ...speech.map((text) => ({ kind: 'speech' as const, speakerId, text })),
  ],
  names: {},
  edited: false,
  createdAt: '2027-04-10T10:00:00+00:00',
});

async function table(
  role: 'gm' | 'player' = 'gm',
  map?: Parameters<typeof tableWorld>[1][0]['map'],
) {
  const world: TableWorld = await tableWorld(role, [map ? { ...cripta, map } : cripta]);
  const copilot = createFakeCopilot();
  const gameLog = createFakeGameLog();
  gameLog.seat(world.campaignId, USER);
  const tableEvents = createFakeTableEvents();
  const mount = () =>
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      copilot,
      gameLog: gameLog.as(USER),
      tableEvents,
    });
  const say = (style: MessageStyle, text: string, userId = USER) =>
    gameLog.store.append({
      campaignId: world.campaignId,
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
      actor: { kind: 'person', userId },
      kind: 'message',
      body: { style, text },
    });
  const speak = (tokenId: string, text: string) =>
    gameLog.store.append({
      campaignId: world.campaignId,
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
      actor: { kind: 'ai_gm' },
      kind: 'speech',
      body: { token_id: tokenId, name: 'Orco', text },
    });
  const publish = async (entry: PublishedNarration) => {
    copilot.narrations_ = [entry, ...copilot.narrations_];
    await act(async () => {
      tableEvents.emit(world.campaignId, { kind: 'narrations' });
      await vi.advanceTimersByTimeAsync(300);
    });
  };
  const heardChat = async () => {
    await act(async () => {
      tableEvents.emit(world.campaignId, { kind: 'events' });
      await vi.advanceTimersByTimeAsync(300);
    });
  };
  const opened = async () => {
    await screen.findByRole('application');
    await waitFor(() => expect(copilot.calls).toContain('narrations'));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
  };
  return { world, copilot, gameLog, mount, say, speak, publish, heardChat, opened };
}

const bubbles = () => [...document.querySelectorAll<HTMLElement>('.speech-bubble')];
const texts = () =>
  bubbles().map((bubble) => bubble.querySelector('[aria-hidden="true"]')?.textContent);
const later = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

describe('speech bubbles on the board', () => {
  test('shows what a token of the game master says over the board, and takes it away after a few seconds', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    expect(bubbles()).toEqual([]);
    await t.publish(narration('n1', ['¡Alto ahí, viajeros!']));
    expect(texts()).toEqual(['¡Alto ahí, viajeros!']);
    const [bubble] = bubbles();
    expect(bubble?.querySelector('[aria-hidden="true"]')?.textContent).toBe('¡Alto ahí, viajeros!');
    expect(bubble?.closest('[aria-hidden="true"]')).toBeNull();
    expect(bubble?.getAttribute('data-tint')).toBe('gm');
    expect(bubble?.parentElement?.className).toBe('speech-layer');
    await later(3000 + 60 * 19 - 400);
    expect(texts()).toEqual(['¡Alto ahí, viajeros!']);
    await later(500);
    expect(bubbles()).toEqual([]);
  });

  test('shows what a person says in character over their character, and not what they do or comment', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.say('action', 'abro la puerta');
    await t.say('ooc', 'vuelvo en un momento');
    await t.heardChat();
    expect(bubbles()).toEqual([]);
    await t.say('speech', 'Yo iré delante');
    await t.heardChat();
    expect(texts()).toEqual(['Yo iré delante']);
  });

  test('gives the bubble of a person and their line in the chat the same colour and the «tú»', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.say('speech', 'Yo iré delante');
    await t.heardChat();
    const [bubble] = bubbles();
    expect(bubble?.getAttribute('data-tint')).toBe('neutral');
    expect(bubble?.querySelector('[aria-label="Habla tu personaje"]')?.textContent).toBe('tú');
    const line = await screen.findByText(/Yo iré delante/, { selector: 'li' });
    expect(line.querySelector('.chat-portrait')?.getAttribute('data-tint')).toBe('neutral');
    expect(line.querySelector('.chat-you')).not.toBeNull();
  });

  test('shows what a speech event makes a token say, whoever wrote it, and only once the board is open', async () => {
    const t = await table();
    await t.speak(ORCO, 'Dicho de antes');
    t.mount();
    await t.opened();
    await later(500);
    expect(bubbles()).toEqual([]);
    await t.speak(ORCO, 'Grrr, ¡fuera!');
    await t.heardChat();
    expect(texts()).toEqual(['Grrr, ¡fuera!']);
  });

  test('shows nothing of what was said before the board opened, even after reopening it', async () => {
    const t = await table();
    t.copilot.narrations_ = [narration('old', ['Ya lo dije'])];
    await t.say('speech', 'Hola de antes');
    const first = t.mount().view;
    await screen.findByText(/Hola de antes/);
    await t.opened();
    await later(500);
    expect(bubbles()).toEqual([]);
    await t.publish(narration('n2', ['Esto es nuevo']));
    expect(texts()).toEqual(['Esto es nuevo']);
    first.unmount();
    document.body.innerHTML = '';
    t.mount();
    await screen.findByText(/Hola de antes/);
    await t.opened();
    await later(500);
    expect(bubbles()).toEqual([]);
  });

  test('shows the lines of one speaker one after another', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.publish(narration('n1', ['Primero', 'Segundo']));
    expect(texts()).toEqual(['Primero']);
    await later(3000 + 60 * 7);
    expect(texts()).toEqual(['Segundo']);
    await later(3000 + 60 * 7);
    expect(bubbles()).toEqual([]);
  });

  test('cuts a long line with an ellipsis, and never keeps it more than nine seconds', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.publish(narration('n1', ['a'.repeat(400)]));
    expect(texts()).toEqual([`${'a'.repeat(MAX_BUBBLE_CHARS - 1)}…`]);
    await later(8400);
    expect(bubbles()).toHaveLength(1);
    await later(700);
    expect(bubbles()).toEqual([]);
  });

  test('follows the token when the board is zoomed', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.publish(narration('n1', ['Hola']));
    const before = bubbles()[0]?.style.left;
    fireEvent.click(screen.getByRole('button', { name: 'Acercar' }));
    await later(100);
    expect(bubbles()[0]?.style.left).not.toBe(before);
  });

  test('puts no bubble over a token the viewer does not see', async () => {
    let map = { ...openMap(8, 8), fog: true };
    for (let x = 0; x < 8; x++) map = withWall(map, { x, y: 2 }, { x, y: 3 });
    const t = await table('player', {
      ...map,
      lights: [
        {
          id: 'l',
          x: 1,
          y: 1,
          brightFeet: 20,
          dimFeet: 10,
          color: '#ffcc66',
          flicker: 'torch',
          tokenId: null,
        },
      ],
    });
    t.mount();
    await t.opened();
    await t.publish(narration('n1', ['Nadie me ve']));
    expect(bubbles()).toEqual([]);
    await t.say('speech', 'Yo sí');
    await t.heardChat();
    expect(texts()).toEqual(['Yo sí']);
    await t.speak(ORCO, 'Tampoco me ven');
    await t.heardChat();
    expect(texts()).toEqual(['Yo sí']);
  });

  test('goes below the token when there is no room above it', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.say('speech', 'a'.repeat(130));
    await t.heardChat();
    expect(bubbles()[0]?.dataset.below).toBe('true');
    await later(10000);
    await t.say('speech', 'Hola');
    await t.heardChat();
    expect(bubbles()[0]?.dataset.below).toBeUndefined();
  });

  test('shows nothing when the narrations cannot be read', async () => {
    const t = await table();
    t.copilot.narrations = async () => ({ ok: false, error: 'network' });
    t.mount();
    await screen.findByRole('application');
    await t.say('speech', 'Sigo aquí');
    await t.heardChat();
    expect(texts()).toEqual(['Sigo aquí']);
  });

  test('puts no bubble over a token that is not on the board', async () => {
    const t = await table();
    t.mount();
    await t.opened();
    await t.publish(narration('n1', ['Estoy en otro sitio'], 'no-such-token'));
    expect(bubbles()).toEqual([]);
  });
});
