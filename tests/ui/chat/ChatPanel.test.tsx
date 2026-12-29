import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import type { ComponentProps } from 'preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { GameLogGateway } from '../../../src/application/gamelog/GameLogGateway';
import type { Services } from '../../../src/application/services';
import { createSpeakers } from '../../../src/application/table/speakers';
import type { TokenSide } from '../../../src/domain/board/GridMap';
import { createContentIllustrations } from '../../../src/infrastructure/assets/contentIllustrations';
import { ChatPanel } from '../../../src/ui/chat/ChatPanel';
import { useGameLog } from '../../../src/ui/chat/useGameLog';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

const CAMPAIGN = 'a0000000-0000-4000-8000-000000000001';
const ID = '10000000-0000-4000-8000-000000000001';
const K1 = 'b0000000-0000-4000-8000-000000000001';
const K2 = 'b0000000-0000-4000-8000-000000000002';
const K3 = 'b0000000-0000-4000-8000-000000000003';

beforeEach(() => localStorage.clear());
afterEach(cleanup);

const whoOf = (actor: { kind: string; userId?: string }) =>
  actor.kind === 'person' ? (actor.userId === 'ana' ? 'Ana' : 'Eva') : 'Máster';

const tableEvents = createFakeTableEvents();

const speakers = createSpeakers({
  seats: [
    {
      id: 's1',
      position: 1,
      userId: 'ana',
      characters: [{ id: 'c1', name: 'Mara', principal: true }],
    },
  ],
  tokens: [],
  viewerId: 'ana',
});

type Extras = Pick<
  ComponentProps<typeof ChatPanel>,
  | 'rolling'
  | 'now'
  | 'tokens'
  | 'thinking'
  | 'turnNote'
  | 'onReading'
  | 'isGm'
  | 'selectedId'
  | 'asGm'
  | 'turnOf'
>;

function Chat({
  newKey,
  queued,
  extras = {},
}: {
  newKey: () => string;
  queued?: boolean;
  extras?: Extras;
}) {
  const log = useGameLog(CAMPAIGN);
  return (
    <ChatPanel
      campaignId={CAMPAIGN}
      log={log}
      userId="ana"
      whoOf={whoOf as never}
      speakers={speakers}
      newKey={newKey}
      {...extras}
      {...(queued === undefined ? {} : { queued })}
    />
  );
}

function setup(
  gameLog?: GameLogGateway,
  keys = [K1, K2, K3],
  secrets: Record<string, { total: number; success: boolean | null }> = {},
  queued?: boolean,
  extras?: Extras,
) {
  const fake = createFakeGameLog();
  fake.seat(CAMPAIGN, 'ana');
  fake.seat(CAMPAIGN, 'eva', 'gm');
  const gateway = gameLog ?? fake.as('ana');
  const next = [...keys];
  const tree = (shown?: Extras) => (
    <ServicesProvider
      services={
        {
          gameLog: gateway,
          illustrations: createContentIllustrations(),
          tableEvents,
          dice: {
            readSecret: async (rollId: string) => {
              const result = secrets[rollId];
              return { ok: true, value: result ? { rollId, result, salt: 's' } : null };
            },
          },
        } as unknown as Services
      }
    >
      <Chat
        newKey={() => next.shift() ?? 'extra'}
        {...(queued === undefined ? {} : { queued })}
        {...(shown ? { extras: shown } : {})}
      />
    </ServicesProvider>
  );
  const view = render(tree(extras));
  return { fake, view, change: (shown: Extras) => view.rerender(tree(shown)) };
}

const write = (text: string) =>
  fireEvent.input(screen.getByLabelText('Tu mensaje'), { target: { value: text } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

describe('while the AI works out its answer', () => {
  test('says so, keeps what was written and lets nobody send', async () => {
    const { fake } = setup(undefined, [K1], {}, true, {
      thinking: { text: 'El máster está pensando…', step: null },
      turnNote: 'Os toca: ¿qué hacéis?',
    });
    expect(screen.getByText('El máster está pensando')).toBeTruthy();
    expect(screen.queryByText('Os toca: ¿qué hacéis?')).toBeNull();
    expect(screen.queryByText(/próxima respuesta/)).toBeNull();
    const box = screen.getByLabelText<HTMLTextAreaElement>('Tu mensaje');
    expect(box.readOnly).toBe(true);
    write('Abro la puerta');
    send();
    fireEvent.keyDown(box, { key: 'Enter' });
    expect(box.value).toBe('Abro la puerta');
    expect(screen.queryByRole('button', { name: 'Enviar' })?.hasAttribute('disabled')).toBe(true);
    expect(await fake.as('ana').latest(CAMPAIGN)).toMatchObject({ value: { events: [] } });
  });

  test('says whose turn it is where people write, when nobody is awaited', () => {
    setup(undefined, [K1], {}, undefined, { turnNote: 'Os toca: ¿qué hacéis?' });
    expect(screen.getByText('Os toca: ¿qué hacéis?').className).toBe('chat-turn');
    cleanup();
    setup();
    expect(document.querySelector('.chat-turn')).toBeNull();
  });

  test('tells who reads or writes', () => {
    const onReading = vi.fn();
    setup(undefined, [K1], {}, false, { onReading });
    fireEvent.focusIn(screen.getByLabelText('Tu mensaje'));
    fireEvent.touchEnd(screen.getByRole('log'));
    expect(onReading).toHaveBeenCalledTimes(2);
  });
});

describe('while the round is past the players', () => {
  const NOTE = 'Se tendrá en cuenta en la próxima respuesta del máster';

  test('says what is written now waits for the next answer of the game master, and still lets it be sent', async () => {
    setup(undefined, [K1], {}, true);
    expect(screen.getByText(NOTE)).toBeTruthy();
    write('Abro la puerta');
    send();
    expect(await screen.findByText(/Abro la puerta/)).toBeTruthy();
  });
});

describe('the speakers of the chat', () => {
  test('colours the portrait and the name of each speaker, and marks the own lines with «tú»', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    fake.seat(CAMPAIGN, 'eva');
    for (const [userId, style, text] of [
      ['ana', 'speech', 'Hola'],
      ['eva', 'ooc', 'Ojo'],
    ] as const) {
      await fake.store.append({
        campaignId: CAMPAIGN,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
        actor: { kind: 'person', userId },
        kind: 'message',
        body: { style, text },
      });
    }
    setup(fake.as('ana'));
    const mine = (await screen.findByText(/Hola/)).closest('li') as HTMLElement;
    const theirs = (await screen.findByText(/Ojo/)).closest('li') as HTMLElement;
    expect(mine.querySelector('.chat-portrait')?.getAttribute('data-tint')).toBe('1');
    expect(mine.querySelector('.chat-name')?.getAttribute('data-tint')).toBe('1');
    expect(mine.querySelector('.chat-you')?.textContent).toBe(' (tú)');
    expect(theirs.querySelector('.chat-name')?.getAttribute('data-tint')).toBe('neutral');
    expect(theirs.querySelector('.chat-you')).toBeNull();
  });

  test('opens the list with the day of the first line and gives each time its full date', async () => {
    setup(undefined, [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    write('Hola');
    send();
    const line = (await screen.findByText(/Hola/)).closest('li') as HTMLElement;
    const day = screen.getByRole('separator');
    expect(day.textContent).toMatch(/^(Hoy|Ayer|\d+ de \w+)/);
    expect(day.getAttribute('aria-label')).toMatch(/^Mensajes de /);
    expect(line.querySelector('time')?.getAttribute('title')).toMatch(/ de \d{4}, \d\d:\d\d$/);
  });
});

describe('the chat', () => {
  test('says so when nobody has spoken, in a log that announces what is added', async () => {
    setup();
    expect(await screen.findByText('Aún no se ha dicho nada en esta mesa.')).toBeTruthy();
    const log = screen.getByRole('log', { name: 'Mensajes de la mesa' });
    expect(log.getAttribute('aria-live')).toBe('polite');
    expect(log.getAttribute('aria-relevant')).toBe('additions');
  });

  test('offers the three kinds of message and the roll in one row, and starts on action', () => {
    setup();
    const group = screen.getByRole('group', { name: 'Qué quieres hacer' });
    const radios = within(group).getAllByRole('radio') as HTMLInputElement[];
    expect(radios.map((radio) => radio.checked)).toStrictEqual([true, false, false, false]);
    expect(radios.map((radio) => radio.getAttribute('aria-label'))).toStrictEqual([
      'Mi personaje hace…',
      'Mi personaje dice…',
      'Comentario fuera de personaje',
      'Hacer una tirada de dados',
    ]);
    expect([...group.querySelectorAll('label')].map((label) => label.textContent)).toStrictEqual([
      'Hace',
      'Dice',
      'Aparte',
      'Tirar',
    ]);
  });

  test.each([['Mi personaje hace…', /Qué hace tu personaje/]])(
    'suggests in the box what %s is for',
    (label, hint) => {
      setup();
      fireEvent.click(screen.getByLabelText(label));
      const box = screen.getByLabelText('Tu mensaje');
      expect(box.getAttribute('placeholder')).toMatch(hint);
      expect(box.getAttribute('title')).toContain(box.getAttribute('placeholder'));
      expect(box.getAttribute('title')).toMatch(/\(Intro envía; Mayús \+ Intro añade una línea\)$/);
    },
  );

  test('the roll mode swaps the box for the dice, and keeps them mounted when it goes back', () => {
    setup(undefined, undefined, undefined, undefined, {
      rolling: <button type="button">Tirar un d20</button>,
    });
    const dice = screen.getByRole('button', { name: 'Tirar un d20' });
    expect((dice.closest('.chat-rolling') as HTMLElement).dataset.shown).toBe('false');
    fireEvent.click(screen.getByLabelText('Hacer una tirada de dados'));
    expect((dice.closest('.chat-rolling') as HTMLElement).dataset.shown).toBe('true');
    expect(screen.queryByLabelText('Tu mensaje')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull();
    fireEvent.click(screen.getByLabelText('Comentario fuera de personaje'));
    expect((dice.closest('.chat-rolling') as HTMLElement).dataset.shown).toBe('false');
    expect(
      (screen.getByLabelText('Comentario fuera de personaje') as HTMLInputElement).checked,
    ).toBe(true);
    expect(screen.getByLabelText('Tu mensaje')).toBeTruthy();
  });

  test.each([
    ['Mi personaje hace…', 'action', /Ana \(tú\) abro la puerta/],
    ['Mi personaje dice…', 'speech', /Ana:.*«abro la puerta»/],
    ['Comentario fuera de personaje', 'ooc', /fuera de personaje.*Ana:.*abro la puerta/],
  ])('sends a message as %s and shows it', async (label, style, shown) => {
    const { fake } = setup();
    fireEvent.click(screen.getByLabelText(label));
    write('abro la puerta');
    send();
    await waitFor(() => expect(screen.getByRole('log').textContent).toMatch(shown));
    expect(fake.store.rows[0]?.body).toStrictEqual({ style, text: 'abro la puerta' });
  });

  test('sends with Enter, adds a line with Shift and Enter', async () => {
    const { fake } = setup();
    write('uno');
    fireEvent.keyDown(screen.getByLabelText('Tu mensaje'), { key: 'Enter', shiftKey: true });
    expect(fake.store.rows).toHaveLength(0);
    fireEvent.keyDown(screen.getByLabelText('Tu mensaje'), { key: 'Enter' });
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
  });

  test('does not send an empty message, and the button says so', () => {
    const { fake } = setup();
    const button = screen.getByRole('button', { name: 'Enviar' }) as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    write('   ');
    expect(button.disabled).toBe(true);
    fireEvent.keyDown(screen.getByLabelText('Tu mensaje'), { key: 'Enter' });
    expect(fake.store.rows).toHaveLength(0);
    write('x');
    expect(button.disabled).toBe(false);
  });

  test('keeps the draft in the browser and gives it back', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Comentario fuera de personaje'));
    write('a medias');
    cleanup();
    setup();
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('a medias');
    expect(
      (screen.getByLabelText('Comentario fuera de personaje') as HTMLInputElement).checked,
    ).toBe(true);
  });

  test('shows the error and keeps the text when sending fails, and retries with the same key', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const real = fake.as('ana');
    const keys: string[] = [];
    let fail = true;
    const gateway: GameLogGateway = {
      ...real,
      say: async (request) => {
        keys.push(request.requestKey);
        return fail ? { ok: false, error: 'rate_limited' } : real.say(request);
      },
    };
    setup(gateway);
    write('hola');
    send();
    expect((await screen.findByRole('alert')).textContent).toMatch(/Hablas más deprisa/);
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('hola');
    fail = false;
    send();
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(keys).toStrictEqual([K1, K1]);
  });

  test('uses a new key when the text changes between attempts', async () => {
    const keys: string[] = [];
    const gateway = {
      ...createFakeGameLog().as('ana'),
      say: async (request: { requestKey: string }) => {
        keys.push(request.requestKey);
        return { ok: false, error: 'unknown' } as const;
      },
    } as unknown as GameLogGateway;
    setup(gateway);
    write('uno');
    send();
    await screen.findByRole('alert');
    write('dos');
    send();
    await waitFor(() => expect(keys).toHaveLength(2));
    expect(keys).toStrictEqual([K1, K2]);
  });

  test.each([
    [true, 'éxito'],
    [false, 'fallo'],
  ])(
    'a roll that is known to be a success: %s, says %s next to the total',
    async (success, word) => {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      await fake.store.append({
        campaignId: CAMPAIGN,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'roll',
        body: { roll_id: ID, spec: '1d20+3', purpose: 'Sigilo', sealed: false, total: 17, success },
      });
      setup(fake.as('ana'));
      const line = (await screen.findByText(/Eva tira 1d20\+3 \(Sigilo\)/)).closest('li');
      expect(line?.querySelector('strong')?.textContent).toBe('17');
      expect(line?.querySelector('.roll-badge')?.textContent).toBe(word);
      expect(line?.querySelector('svg.icon')).toBeTruthy();
    },
  );

  test('shows a sealed roll as a sealed card and opens it when it is revealed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      const common = {
        campaignId: CAMPAIGN,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      } as const;
      await fake.store.append({
        ...common,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'roll',
        body: { roll_id: ID, spec: '1d20', purpose: 'Sigilo', sealed: true, hidden: 'gm' },
      });
      setup(fake.as('ana'));
      expect(
        await screen.findByText(
          /Eva ha hecho una tirada oculta \(1d20, Sigilo\): solo la ve el máster\./,
        ),
      ).toBeTruthy();
      await fake.store.append({
        ...common,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'roll_revealed',
        body: { roll_id: ID, total: 15, success: null },
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await waitFor(() =>
        expect(screen.getByRole('log').textContent).toMatch(
          /Eva tira 1d20 \(Sigilo\): 15 \(el máster, Eva, la ha revelado\)/,
        ),
      );
      expect(screen.queryByText(/tirada oculta/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('reads a new line as soon as the table says the record grew, without waiting for the next look', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      setup(fake.as('ana'));
      await screen.findByText('Aún no se ha dicho nada en esta mesa.');
      await fake.store.append({
        campaignId: CAMPAIGN,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'message',
        body: { style: 'speech', text: 'Ya estoy aquí' },
      });
      act(() => tableEvents.emit(CAMPAIGN, { kind: 'events' }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(200);
      });
      expect(await screen.findByText(/Ya estoy aquí/)).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  test('shows an open roll and a narration of the AI, and a lone reveal', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const common = {
      campaignId: CAMPAIGN,
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    } as const;
    await fake.store.append({
      ...common,
      actor: { kind: 'person', userId: 'ana' },
      kind: 'roll',
      body: { roll_id: ID, spec: '2d6', purpose: '', sealed: false, total: 8, success: null },
    });
    await fake.store.append({
      ...common,
      actor: { kind: 'ai_gm' },
      kind: 'narration',
      body: { text: 'Truena a lo lejos' },
    });
    await fake.store.append({
      ...common,
      actor: { kind: 'person', userId: 'eva' },
      kind: 'roll_revealed',
      body: { roll_id: 'ffffffff-0000-4000-8000-000000000001', total: 4, success: null },
    });
    setup(fake.as('ana'));
    const log = await screen.findByRole('log');
    await waitFor(() => expect(log.textContent).toMatch(/Ana tira 2d6: 8/));
    await waitFor(() => expect(log.textContent).toMatch(/Truena a lo lejos/));
    await waitFor(() => expect(log.textContent).toMatch(/Eva ha revelado una tirada oculta: 4\./));
  });

  test('loads older messages on request, and only while there are some', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    for (let n = 1; n <= 60; n += 1) {
      await fake.store.append({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'ana' },
        kind: 'message',
        body: { style: 'ooc', text: `mensaje ${n}` },
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      });
    }
    setup(fake.as('ana'));
    const more = await screen.findByRole('button', { name: 'Ver mensajes anteriores' });
    expect(screen.queryByText(/mensaje 5$/)).toBeNull();
    expect(screen.getByText(/mensaje 60$/)).toBeTruthy();
    fireEvent.click(more);
    await waitFor(() => expect(screen.getByText(/mensaje 5$/)).toBeTruthy());
    expect(screen.queryByRole('button', { name: 'Ver mensajes anteriores' })).toBeNull();
  });

  test('keeps the line being read in its place when older ones come in over it', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    for (let n = 1; n <= 60; n += 1) {
      await fake.store.append({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'ana' },
        kind: 'message',
        body: { style: 'ooc', text: `mensaje ${n}` },
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      });
    }
    const tall = vi
      .spyOn(HTMLElement.prototype, 'scrollHeight', 'get')
      .mockImplementation(function (this: HTMLElement) {
        return this.querySelectorAll('.chat-line').length * 10;
      });
    try {
      setup(fake.as('ana'));
      const more = await screen.findByRole('button', { name: 'Ver mensajes anteriores' });
      const log = screen.getByRole('log');
      const shown = log.scrollHeight;
      await waitFor(() => expect(log.scrollTop).toBe(shown));
      fireEvent.scroll(log);
      log.scrollTop = 0;
      fireEvent.scroll(log);
      fireEvent.click(more);
      await waitFor(() => expect(screen.getByText(/mensaje 5$/)).toBeTruthy());
      expect(log.scrollHeight).toBeGreaterThan(shown);
      expect(log.scrollTop).toBe(log.scrollHeight - shown);
    } finally {
      tall.mockRestore();
    }
  });

  test('says what failed when the record cannot be read, and when older ones cannot', async () => {
    const fake = createFakeGameLog().as('ana');
    let calls = 0;
    const gateway: GameLogGateway = {
      ...fake,
      latest: async () => {
        calls += 1;
        return calls === 1
          ? { ok: false, error: 'network' }
          : { ok: true, value: { events: [], older: 5, newest: 9 } };
      },
      older: async () => ({ ok: false, error: 'unknown' }),
    };
    const { view } = setup(gateway);
    expect((await screen.findByRole('alert')).textContent).toMatch(/cuervos mensajeros/);
    view.unmount();
    setup(gateway);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver mensajes anteriores' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/se ha perdido en el camino/);
  });

  test('looks for news every few seconds and ignores a look that fails', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      const real = fake.as('ana');
      let fail = true;
      const looks: number[] = [];
      const gateway: GameLogGateway = {
        ...real,
        newer: async (campaignId, after) => {
          looks.push(after);
          return fail ? { ok: false, error: 'network' } : real.newer(campaignId, after);
        },
      };
      setup(gateway);
      await screen.findByText('Aún no se ha dicho nada en esta mesa.');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toStrictEqual([0]);
      fail = false;
      await fake.store.append({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'message',
        body: { style: 'speech', text: 'Buenas' },
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      });
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(await screen.findByText(/Buenas/)).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toStrictEqual([0, 0, 1]);
    } finally {
      vi.useRealTimers();
    }
  });

  test('says a roll hidden from everyone is for the roller alone', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'person', userId: 'eva' },
      kind: 'roll',
      body: { roll_id: ID, spec: '1d20', purpose: '', sealed: true, hidden: 'self' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    setup(fake.as('ana'));
    expect(await screen.findByText(/solo la ve quien la ha hecho\./)).toBeTruthy();
  });

  test('shows a hidden roll open to the reader who may read its secret, and says it is private', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'person', userId: 'ana' },
      kind: 'roll',
      body: { roll_id: ID, spec: '1d20', purpose: '', sealed: true, hidden: 'self' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    setup(fake.as('ana'), undefined, { [ID]: { total: 13, success: null } });
    await waitFor(() =>
      expect(screen.getByRole('log').textContent).toMatch(/Ana tira 1d20: 13 \(solo la ves tú\)/),
    );
  });

  test('keeps the log silent until the first page has come, and announces afterwards', async () => {
    let release: () => void = () => {};
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const real = fake.as('ana');
    const gateway: GameLogGateway = {
      ...real,
      latest: async (campaignId) => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return real.latest(campaignId);
      },
    };
    setup(gateway);
    const log = screen.getByRole('log');
    expect(log.getAttribute('aria-live')).toBe('off');
    await act(async () => release());
    await waitFor(() => expect(log.getAttribute('aria-live')).toBe('polite'));
  });

  test('follows the newest line unless the reader has scrolled up', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      const add = (text: string) =>
        fake.store.append({
          campaignId: CAMPAIGN,
          actor: { kind: 'person', userId: 'eva' },
          kind: 'message',
          body: { style: 'ooc', text },
          visibility: 'all',
          audienceUserId: null,
          requestKey: null,
        });
      await add('uno');
      setup(fake.as('ana'));
      const log = await screen.findByRole('log');
      await screen.findByText(/uno/);
      let height = 500;
      Object.defineProperty(log, 'scrollHeight', { get: () => height, configurable: true });
      Object.defineProperty(log, 'clientHeight', { value: 100, configurable: true });
      vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(() => height - 20);
      await add('dos');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await screen.findByText(/dos/);
      expect(log.scrollTop).toBe(500);
      height = 700;
      fireEvent.scroll(log);
      await add('dos y medio');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await screen.findByText(/dos y medio/);
      expect(log.scrollTop).toBe(700);
      log.scrollTop = 100;
      fireEvent.scroll(log);
      height = 900;
      await add('tres');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await screen.findByText(/tres/);
      expect(log.scrollTop).toBe(100);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('where the chat stands when something new comes', () => {
  /** A log of 300 of tall content per line, seen through a window of 100. */
  async function chat(lineHeight = 300) {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const append = (actor: object, kind: string, body: object) =>
      fake.store.append({
        campaignId: CAMPAIGN,
        actor,
        kind,
        body,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      } as never);
    const tell = (text: string) => append({ kind: 'ai_gm' }, 'narration', { text });
    const say = (text: string) =>
      append({ kind: 'person', userId: 'ana' }, 'message', { style: 'speech', text });
    const lines = () => [...document.querySelectorAll('.chat-line')];
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return lines().indexOf(this) * lineHeight;
    });
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(
      () => lines().length * lineHeight,
    );
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    await tell('uno');
    const { view } = setup(fake.as('ana'));
    await screen.findByText('uno');
    const log = screen.getByRole('log');
    await waitFor(() => expect(log.scrollTop).toBe(lineHeight));
    fireEvent.scroll(log);
    const arrives = async (text: string) => {
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await screen.findByText(new RegExp(text));
    };
    const go = (top: number) => {
      log.scrollTop = top;
      fireEvent.scroll(log);
    };
    return { log, tell, say, arrives, go, view };
  }
  const mark = () => screen.queryByRole('separator', { name: 'Nuevo' });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  test('is the first word of a long text, with a mark over it, and it stays as more comes', async () => {
    const { log, tell, arrives } = await chat();
    expect(mark()).toBeNull();
    await tell('dos');
    await arrives('dos');
    expect(log.scrollTop).toBe(292);
    fireEvent.scroll(log);
    expect(mark()?.closest('li')?.nextElementSibling?.textContent).toMatch(/dos/);
    await tell('tres');
    await arrives('tres');
    expect(log.scrollTop).toBe(292);
    expect(mark()?.closest('li')?.nextElementSibling?.textContent).toMatch(/dos/);
  });

  test('offers to go to the end while it is out of sight, and then follows what comes', async () => {
    const { log, tell, arrives } = await chat();
    const toEnd = () => screen.queryByRole('button', { name: 'Ir a lo último' });
    await tell('dos');
    await arrives('dos');
    fireEvent.scroll(log);
    fireEvent.click(toEnd() as HTMLElement);
    expect(log.scrollTop).toBe(600);
    expect(document.activeElement).toBe(log);
    expect(mark()).toBeNull();
    await waitFor(() => expect(toEnd()).toBeNull());
    await tell('tres');
    await arrives('tres');
    expect(log.scrollTop).toBe(592);
    expect(toEnd()).not.toBeNull();
  });

  test('is the next text once the one before has been read to its end', async () => {
    const { log, tell, arrives, go } = await chat();
    await tell('dos');
    await arrives('dos');
    go(500);
    await tell('tres');
    await arrives('tres');
    expect(log.scrollTop).toBe(592);
    expect(mark()?.closest('li')?.nextElementSibling?.textContent).toMatch(/tres/);
  });

  test('is the end while what comes fits, with no mark', async () => {
    const { log, tell, arrives } = await chat(40);
    await tell('dos');
    await arrives('dos');
    expect(log.scrollTop).toBe(80);
    expect(mark()).toBeNull();
  });

  test('does not move whoever has gone up, and marks what they have not read', async () => {
    const { log, tell, arrives, go } = await chat();
    go(50);
    await tell('dos');
    await arrives('dos');
    expect(log.scrollTop).toBe(50);
    expect(mark()?.closest('li')?.nextElementSibling?.textContent).toMatch(/dos/);
  });

  test('goes to what the person has just written, wherever they were, and takes the mark away', async () => {
    const { log, tell, say, arrives, go } = await chat();
    go(50);
    await tell('dos');
    await arrives('dos');
    await say('tres');
    await arrives('tres');
    expect(log.scrollTop).toBe(592);
    expect(mark()).toBeNull();
  });
});

describe('a log that changes size', () => {
  test('keeps showing its end, unless the reader has gone up, until it leaves the page', async () => {
    const observed: Element[] = [];
    let resized = () => {};
    let watching = true;
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          resized = callback;
        }
        observe(element: Element) {
          observed.push(element);
        }
        disconnect() {
          watching = false;
        }
      },
    );
    try {
      const { view } = setup();
      const log = await screen.findByRole('log');
      Object.defineProperty(log, 'scrollHeight', { value: 500, configurable: true });
      Object.defineProperty(log, 'clientHeight', { value: 100, configurable: true });
      expect(observed).toStrictEqual([log]);
      resized();
      expect(log.scrollTop).toBe(500);
      fireEvent.scroll(log);
      log.scrollTop = 200;
      fireEvent.scroll(log);
      resized();
      expect(log.scrollTop).toBe(200);
      expect(watching).toBe(true);
      view.unmount();
      await waitFor(() => expect(watching).toBe(false));
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('the speaker picker', () => {
  const T1 = 'c0000000-0000-4000-8000-000000000001';
  const T2 = 'c0000000-0000-4000-8000-000000000002';
  const NPC = 'c0000000-0000-4000-8000-000000000003';
  const token = (id: string, ownerId: string | null, label: string, side: TokenSide = 'party') => ({
    id,
    ownerId,
    characterId: `sheet-${id}`,
    label,
    side,
  });
  const pipos = [token(T2, 'ana', 'Pipo Garrahonda'), token(T1, 'ana', 'Pipo Uno')];
  const picker = () =>
    screen.queryByRole('combobox', { name: 'Quién habla' }) as HTMLSelectElement | null;
  const written = (fake: ReturnType<typeof setup>['fake']) =>
    fake.store.rows.map((row) => row.body);

  test('is not there with one character, which the message is said through', async () => {
    const { fake } = setup(undefined, [K1], {}, undefined, {
      tokens: [token(T1, 'ana', 'Pipo Uno'), token(NPC, null, 'Gul')],
    });
    expect(picker()).toBeNull();
    write('Hola');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    expect(written(fake)).toStrictEqual([{ style: 'action', text: 'Hola', token_id: T1 }]);
  });

  test('is there with two characters and speaks through the first by id', async () => {
    const { fake } = setup(undefined, [K1], {}, undefined, { tokens: pipos });
    expect(screen.getByText('Habla:')).toBeTruthy();
    expect(picker()?.value).toBe(T1);
    expect(
      within(picker() as HTMLElement)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toStrictEqual(['Pipo Uno', 'Pipo Garrahonda']);
    write('Hola');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    expect(written(fake)).toStrictEqual([{ style: 'action', text: 'Hola', token_id: T1 }]);
  });

  test('says the line through the one picked, and keeps the choice for the next', async () => {
    const { fake } = setup(undefined, [K1, K2], {}, undefined, { tokens: pipos });
    fireEvent.change(picker() as HTMLElement, { target: { value: T2 } });
    write('Hola');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    await waitFor(() => expect(picker()?.value).toBe(T2));
    write('Otra');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(2));
    expect(written(fake).map((body) => (body as { token_id: string }).token_id)).toStrictEqual([
      T2,
      T2,
    ]);
  });

  test('speaks as the character of the turn, and drops the one picked when the turn passes', () => {
    const { change } = setup(undefined, [K1], {}, undefined, { tokens: pipos, turnOf: [T2] });
    expect(picker()?.value).toBe(T2);
    fireEvent.change(picker() as HTMLElement, { target: { value: T1 } });
    change({ tokens: pipos, turnOf: [T2] });
    expect(picker()?.value).toBe(T1);
    change({ tokens: pipos, turnOf: [NPC] });
    change({ tokens: pipos, turnOf: [T2] });
    expect(picker()?.value).toBe(T2);
  });

  test('lets the game master speak as themselves or through a party token', async () => {
    const { fake } = setup(undefined, [K1, K2], {}, undefined, {
      tokens: [token(NPC, null, 'Gul'), token(T1, 'eva', 'Mara'), token(T2, null, 'Orco', 'foe')],
      isGm: true,
    });
    expect(
      within(picker() as HTMLElement)
        .getAllByRole('option')
        .map((o) => o.textContent),
    ).toStrictEqual(['Máster', 'Mara', 'Gul']);
    expect(picker()?.value).toBe('');
    write('Hola');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    await waitFor(() =>
      expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe(''),
    );
    fireEvent.change(picker() as HTMLElement, { target: { value: NPC } });
    write('Soy Gul');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(2));
    fireEvent.change(picker() as HTMLElement, { target: { value: '' } });
    expect(picker()?.value).toBe('');
    expect(written(fake)).toStrictEqual([
      { style: 'action', text: 'Hola' },
      { style: 'action', text: 'Soy Gul', token_id: NPC },
    ]);
  });

  test('shows a line said through a token with the name of that token', async () => {
    setup(undefined, [K1], {}, undefined, { tokens: pipos });
    write('Hola');
    send();
    const line = (await screen.findByText(/Hola/)).closest('li') as HTMLElement;
    expect(line.querySelector('.chat-name')?.textContent).toBe('Pipo Uno');
  });
});

describe('the combat lines', () => {
  const FOE = 'a0000000-0000-4000-8000-0000000000f1';
  const common = {
    campaignId: CAMPAIGN,
    visibility: 'all',
    audienceUserId: null,
    requestKey: null,
    actor: { kind: 'ai_gm' },
  } as const;

  test('shows a marker as a line with no name and a creature with its name, portrait and colour', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      ...common,
      kind: 'combat',
      body: { combat_id: ID, step: 'round', round: 2 },
    } as never);
    await fake.store.append({
      ...common,
      kind: 'combat_roll',
      body: {
        roll_id: 'r1',
        what: 'attack',
        who: { token_id: FOE, name: 'Orco' },
        spec: '1d20+4',
        total: 17,
        target: { token_id: ID, name: 'Mara' },
        against: 15,
        outcome: 'miss',
      },
    } as never);
    setup(fake.as('ana'));
    const marker = (await screen.findByText('Asalto 2')).closest('li') as HTMLElement;
    expect(marker.classList.contains('chat-combat-marker')).toBe(true);
    expect(marker.querySelector('.chat-portrait')).toBeNull();
    const line = (await screen.findByText(/ataca a Mara: 17 contra CA 15\. Falla/)).closest(
      'li',
    ) as HTMLElement;
    expect(line.classList.contains('chat-combat')).toBe(true);
    expect(line.classList.contains('chat-combat-marker')).toBe(false);
    expect(line.querySelector('.chat-name')?.textContent).toBe('Orco');
    expect(line.querySelector('.chat-name')?.getAttribute('data-tint')).toBe('gm');
    expect(line.querySelector('.chat-portrait')?.textContent).toBe('O');
  });

  test('shows a creature not seen as Desconocido, in gold, with a question mark and no token', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      ...common,
      actor: { kind: 'person', userId: 'ana' },
      kind: 'combat_effect',
      body: { what: 'dying', who: null },
    } as never);
    setup(fake.as('ana'));
    const line = (await screen.findByText(/cae inconsciente/, { selector: '.chat-line' })).closest(
      'li',
    ) as HTMLElement;
    expect(line.querySelector('.chat-name')?.textContent).toBe('Desconocido');
    expect(line.querySelector('.chat-name')?.getAttribute('data-tint')).toBe('gm');
    expect(line.querySelector('.chat-portrait')?.textContent).toBe('?');
    expect(line.querySelector('.chat-you')).toBeNull();
  });

  test.each([
    [false, 'Desconocido'],
    [true, 'Orco'],
  ])('with the master place as %s, reads the line of %s', async (asGm, name) => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana', 'gm');
    const twin = 'b0000000-0000-4000-8000-0000000000e1';
    const body = (who: unknown) => ({ what: 'down', who, twin });
    await fake.store.append({
      ...common,
      visibility: 'gm',
      kind: 'combat_effect',
      body: body({ token_id: FOE, name: 'Orco' }),
    } as never);
    await fake.store.append({ ...common, kind: 'combat_effect', body: body(null) } as never);
    setup(fake.as('ana'), undefined, undefined, undefined, { asGm });
    const names = await screen.findAllByText(/^(Orco|Desconocido)$/, {
      selector: 'summary *',
    });
    expect(names.map((node) => node.textContent)).toStrictEqual([name]);
  });
});

describe('the runs of a fight, in the chat', () => {
  const orc = { token_id: 'b0000000-0000-4000-8000-0000000000f1', name: 'Orco' };
  async function fight(...bodies: [string, object][]) {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    for (const [kind, body] of bodies) {
      await fake.store.append({
        campaignId: CAMPAIGN,
        actor: { kind: 'ai_gm' },
        kind,
        body,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      } as never);
    }
    setup(fake.as('ana'));
  }
  const turn: [string, object] = [
    'combat',
    { combat_id: 'b0000000-0000-4000-8000-0000000000c1', step: 'turn', round: 1, who: orc },
  ];

  test('are one line with what came of them, which opens to the whole of each', async () => {
    await fight(
      turn,
      ['combat_effect', { what: 'heal', who: orc, amount: 3 }],
      ['combat_effect', { what: 'dying', who: orc }],
    );
    await screen.findAllByText(/cae inconsciente/);
    expect(document.querySelector('.chat-run summary')?.textContent).toBe(
      'Orco recupera 3 PG · Orco cae inconsciente',
    );
    const inside = [...document.querySelectorAll('.chat-run .chat-line')];
    expect(inside.map((line) => line.textContent)).toMatchObject([
      expect.stringContaining('Turno de Orco'),
      expect.stringContaining('recupera 3 PG'),
      expect.stringContaining('cae inconsciente'),
    ]);
  });

  test('with nothing but whose turn it is there is no line to open', async () => {
    await fight(turn);
    expect(await screen.findByText('Turno de Orco')).toBeTruthy();
    expect(document.querySelector('.chat-run')).toBeNull();
  });
});

describe('a game master that gave up, in the chat', () => {
  test('leaves what it was doing, at its hour', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'ai_gm' },
      kind: 'gm_lost',
      body: { reason: 'timeout', doing: 'fighting' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    } as never);
    setup(fake.as('ana'));
    const line = (await screen.findByText(/llevando el combate/)).closest('li');
    expect(line?.className).toBe('chat-line chat-lost');
    expect(line?.dataset.seq).toBe('1');
    expect(line?.textContent).toMatch(/^\d\d:\d\d El máster estaba llevando el combate/);
  });
});

describe('the change of who runs the game, in the chat', () => {
  test('says it with a separator that has its own name, in the words of the mode', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    fake.seat(CAMPAIGN, 'eva', 'gm');
    const line = (body: unknown, kind: string) =>
      ({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'eva' },
        kind,
        body,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      }) as never;
    await fake.store.append(line({ mode: 'humano' }, 'gm_mode'));
    await fake.store.append(line({ mode: 'copiloto' }, 'gm_mode'));
    await fake.store.append(line({ mode: 'ia' }, 'gm_mode'));
    await fake.store.append(line({ text: 'La puerta cruje' }, 'narration'));
    setup(fake.as('ana'), [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    await screen.findByText(/La puerta cruje/);
    const names = screen.getAllByRole('separator').map((item) => item.getAttribute('aria-label'));
    expect(names.slice(1)).toStrictEqual([
      'A partir de aquí dirige quien hace de máster',
      'A partir de aquí dirige quien hace de máster, con la IA de copiloto',
      'A partir de aquí dirige la IA',
    ]);
    const first = screen.getByRole('separator', { name: 'A partir de aquí dirige la IA' });
    expect(first.textContent).toBe('A partir de aquí dirige la IA');
  });
});

describe('the rest in the chat', () => {
  test('is a separator for the day that begins, with what each person got under it', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'person', userId: 'eva' },
      kind: 'rest',
      body: { what: 'long', day: 2, who: [{ name: 'Ana', hp: 12 }] },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    } as never);
    setup(fake.as('ana'), [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    expect(await screen.findByRole('separator', { name: 'Día 3' })).toBeTruthy();
    expect(screen.getByText('Descanso largo del día 2. Ana recupera 12 PG.')).toBeTruthy();
  });
});

test('what somebody gets is a line with no separator of its own', async () => {
  const fake = createFakeGameLog();
  fake.seat(CAMPAIGN, 'ana');
  await fake.store.append({
    campaignId: CAMPAIGN,
    actor: { kind: 'ai_gm' },
    kind: 'award',
    body: { who: ['Mara'], of: 'item', what: 'Llave', amount: 1 },
    visibility: 'all',
    audienceUserId: null,
    requestKey: null,
  } as never);
  setup(fake.as('ana'), [K1]);
  expect(await screen.findByText('Mara recibe: Llave.')).toBeTruthy();
});

describe('the sessions in the chat', () => {
  const sessionLine = (step: 'start' | 'end', number: number) => ({
    campaignId: CAMPAIGN,
    actor: { kind: 'person', userId: 'eva' } as const,
    kind: 'session' as const,
    body: { step, number },
    visibility: 'all' as const,
    audienceUserId: null,
    requestKey: null,
  });

  async function played() {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    fake.seat(CAMPAIGN, 'eva', 'gm');
    await fake.store.append(sessionLine('start', 3));
    await fake.store.append({
      ...sessionLine('start', 0),
      kind: 'narration',
      body: { text: 'La puerta cruje' },
    });
    await fake.store.append(sessionLine('end', 3));
    setup(fake.as('ana'), [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    await screen.findByText(/La puerta cruje/);
  }

  test('marks where a session starts and where it ends with a separator that has its own name', async () => {
    await played();
    const start = screen.getByRole('separator', { name: /^Sesión 3 · \d+ de \w+$/ });
    expect(start.textContent).toBe(start.getAttribute('aria-label'));
    const end = screen.getByRole('separator', { name: 'Fin de la sesión 3' });
    expect(end.textContent).toBe('Fin de la sesión 3');
    expect(start.classList.contains('chat-session')).toBe(true);
  });
});

describe('the portrait of who speaks', () => {
  class LoadingImage {
    onload: (() => void) | null = null;
    #src = '';
    get src() {
      return this.#src;
    }
    set src(value: string) {
      this.#src = value;
      queueMicrotask(() => this.onload?.());
    }
  }

  test('is the stock portrait of the character the line was said through, once it has loaded', async () => {
    vi.stubGlobal('Image', LoadingImage);
    try {
      const T1 = 'c0000000-0000-4000-8000-000000000001';
      const T2 = 'c0000000-0000-4000-8000-000000000002';
      const { fake } = setup(undefined, [K1], {}, undefined, {
        tokens: [
          {
            id: T1,
            ownerId: 'ana',
            characterId: null,
            label: 'Mara',
            side: 'party',
            defaultPortrait: 'elfo-f-magico',
          },
          { id: T2, ownerId: 'ana', characterId: null, label: 'Zeta', side: 'party' },
        ],
      });
      write('Hola');
      send();
      await waitFor(() => expect(fake.store.rows).toHaveLength(1));
      const face = await waitFor(() => {
        const found = document.querySelector('.chat-portrait img');
        expect(found).not.toBeNull();
        return found as HTMLImageElement;
      });
      expect(face.getAttribute('src')).toBe('/bedian/portraits/elfo-f-magico.webp');
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
