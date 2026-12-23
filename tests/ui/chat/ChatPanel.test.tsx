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
  'rolling' | 'now' | 'tokens' | 'isGm' | 'selectedId' | 'asGm'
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
  const view = render(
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
        {...(extras ? { extras } : {})}
      />
    </ServicesProvider>,
  );
  return { fake, view };
}

const write = (text: string) =>
  fireEvent.input(screen.getByLabelText('Tu mensaje'), { target: { value: text } });
const send = () => fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));

describe('while the round is past the players', () => {
  const NOTE = 'Se tendrá en cuenta en la próxima respuesta del máster';

  test('says what is written now waits for the next answer of the game master, and still lets it be sent', async () => {
    setup(undefined, [K1], {}, true);
    expect(screen.getByText(NOTE)).toBeTruthy();
    write('Abro la puerta');
    send();
    expect(await screen.findByText(/Abro la puerta/)).toBeTruthy();
  });

  test('says nothing while it is the turn of the players', () => {
    setup(undefined, [K1], {}, false);
    expect(screen.queryByText(NOTE)).toBeNull();
  });

  test('says nothing by default', () => {
    setup();
    expect(screen.queryByText(NOTE)).toBeNull();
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
      'Fuera de personaje',
      'Tirada',
    ]);
  });

  test.each([
    ['Mi personaje hace…', /Qué hace tu personaje/],
    ['Mi personaje dice…', /Qué dice tu personaje/],
    ['Comentario fuera de personaje', /Lo fuera de personaje no cuenta como acción/],
  ])('suggests in the box what %s is for', (label, hint) => {
    setup();
    fireEvent.click(screen.getByLabelText(label));
    const box = screen.getByLabelText('Tu mensaje');
    expect(box.getAttribute('placeholder')).toMatch(hint);
    expect(box.getAttribute('title')).toContain(box.getAttribute('placeholder'));
    expect(box.getAttribute('title')).toMatch(/\(Intro envía; Mayús \+ Intro añade una línea\)$/);
  });

  test('has one box with a send button, and no hint lines', () => {
    setup();
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).rows).toBe(1);
    expect(screen.queryByText('Tu mensaje')).toBeNull();
    expect(screen.queryByText(/Mayús \+ Intro añade/)).toBeNull();
  });

  test('grows with what is written', () => {
    setup();
    const box = screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement;
    Object.defineProperty(box, 'scrollHeight', { configurable: true, value: 72 });
    write('uno\ndos\ntres');
    expect(box.style.height).toBe('72px');
  });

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

  test('the roll mode does not change the kind of message kept in the draft', () => {
    setup();
    fireEvent.click(screen.getByLabelText('Mi personaje dice…'));
    write('hola');
    fireEvent.click(screen.getByLabelText('Hacer una tirada de dados'));
    fireEvent.click(screen.getByLabelText('Mi personaje dice…'));
    expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe('hola');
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

  test('empties the box after sending and keeps the kind chosen', async () => {
    setup();
    fireEvent.click(screen.getByLabelText('Mi personaje dice…'));
    write('hola');
    send();
    await waitFor(() =>
      expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe(''),
    );
    expect((screen.getByLabelText('Mi personaje dice…') as HTMLInputElement).checked).toBe(true);
    expect(document.activeElement).toBe(screen.getByLabelText('Tu mensaje'));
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

  test('forgets the draft once it is sent', async () => {
    setup();
    write('hola');
    send();
    await waitFor(() =>
      expect((screen.getByLabelText('Tu mensaje') as HTMLTextAreaElement).value).toBe(''),
    );
    expect(localStorage.length).toBe(0);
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

  test('a roll with no verdict has no badge', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
      actor: { kind: 'person', userId: 'eva' },
      kind: 'roll',
      body: { roll_id: ID, spec: '2d6', purpose: '', sealed: false, total: 8, success: null },
    });
    setup(fake.as('ana'));
    const line = (await screen.findByText(/Eva tira 2d6/)).closest('li');
    expect(line?.querySelector('.roll-badge')).toBeNull();
  });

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

  test('puts the initial of whoever speaks before each of their lines, and none before the narrator', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const common = {
      campaignId: CAMPAIGN,
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    } as const;
    const bodies = [
      ['message', { style: 'speech', text: 'Hola' }],
      ['message', { style: 'ooc', text: 'Un momento' }],
      ['roll', { roll_id: ID, spec: '1d20', purpose: '', sealed: false, total: 9, success: null }],
      ['roll_revealed', { roll_id: K1, total: 4, success: null }],
      ['roll', { roll_id: K2, spec: '1d4', purpose: '', sealed: true, hidden: 'gm' }],
    ] as const;
    for (const [kind, body] of bodies) {
      await fake.store.append({
        ...common,
        actor: { kind: 'person', userId: 'eva' },
        kind,
        body,
      } as never);
    }
    await fake.store.append({
      ...common,
      actor: { kind: 'ai_gm' },
      kind: 'narration',
      body: { text: 'Llueve.' },
    });
    setup(fake.as('ana'));
    await screen.findByText(/Llueve\./);
    const portraits = [...document.querySelectorAll('.chat-portrait')];
    expect(portraits.map((portrait) => portrait.textContent)).toStrictEqual(['E', 'E']);
    expect(document.querySelectorAll('.chat-roll svg.icon')).toHaveLength(3);
    expect(portraits.every((portrait) => portrait.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
    expect(
      screen
        .getByText(/Llueve\./)
        .closest('li')
        ?.querySelector('.chat-portrait'),
    ).toBeNull();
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

  test('shows a sealed roll that has no reason without a trailing comma', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'person', userId: 'ana' },
      kind: 'roll',
      body: { roll_id: ID, spec: '1d20', purpose: '', sealed: true, hidden: 'gm' },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    });
    setup(fake.as('ana'));
    expect(
      await screen.findByText(/Ana ha hecho una tirada oculta \(1d20\): solo la ve el máster\./),
    ).toBeTruthy();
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
      await add('dos');
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      await screen.findByText(/dos/);
      expect(log.scrollTop).toBe(500);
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

  test('goes back to the newest line when a chat that was hidden is shown again', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    function Shown({ active }: { active: boolean }) {
      const log = useGameLog(CAMPAIGN);
      return (
        <ChatPanel
          campaignId={CAMPAIGN}
          log={log}
          userId="ana"
          whoOf={whoOf as never}
          speakers={speakers}
          active={active}
        />
      );
    }
    const tree = (active: boolean) => (
      <ServicesProvider
        services={{ gameLog: fake.as('ana'), tableEvents, dice: {} } as unknown as Services}
      >
        <Shown active={active} />
      </ServicesProvider>
    );
    const view = render(tree(false));
    const log = await screen.findByRole('log');
    Object.defineProperty(log, 'scrollHeight', { get: () => 700, configurable: true });
    Object.defineProperty(log, 'clientHeight', { value: 100, configurable: true });
    expect(log.scrollTop).toBe(0);
    view.rerender(tree(true));
    await waitFor(() => expect(log.scrollTop).toBe(700));
  });

  test('tries the first page again on the next look when it failed', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      await fake.store.append({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'message',
        body: { style: 'ooc', text: 'hola de nuevo' },
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      });
      const real = fake.as('ana');
      let attempts = 0;
      const gateway: GameLogGateway = {
        ...real,
        latest: async (campaignId) => {
          attempts += 1;
          return attempts === 1 ? { ok: false, error: 'not_ready' } : real.latest(campaignId);
        },
      };
      setup(gateway);
      expect(await screen.findByText(/aún no está disponible/)).toBeTruthy();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(await screen.findByText(/hola de nuevo/)).toBeTruthy();
      expect(screen.queryByText(/aún no está disponible/)).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  test('does not look for news before the first page has come, nor twice at once', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const fake = createFakeGameLog();
      fake.seat(CAMPAIGN, 'ana');
      const real = fake.as('ana');
      let releaseFirst: () => void = () => {};
      let releaseLook: () => void = () => {};
      const looks: number[] = [];
      const gateway: GameLogGateway = {
        ...real,
        latest: async (campaignId) => {
          await new Promise<void>((resolve) => {
            releaseFirst = resolve;
          });
          return real.latest(campaignId);
        },
        newer: async (campaignId, after) => {
          looks.push(after);
          await new Promise<void>((resolve) => {
            releaseLook = resolve;
          });
          return real.newer(campaignId, after);
        },
      };
      setup(gateway);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toStrictEqual([]);
      await act(async () => {
        releaseFirst();
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toStrictEqual([0]);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toStrictEqual([0]);
      await act(async () => {
        releaseLook();
        await vi.advanceTimersByTimeAsync(5100);
      });
      expect(looks).toHaveLength(2);
    } finally {
      vi.useRealTimers();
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
    label,
    side,
  });
  const pipos = [token(T2, 'ana', 'Pipo Garrahonda'), token(T1, 'ana', 'Pipo Uno')];
  const picker = () =>
    screen.queryByRole('combobox', { name: 'Quién habla' }) as HTMLSelectElement | null;
  const written = (fake: ReturnType<typeof setup>['fake']) =>
    fake.store.rows.map((row) => row.body);

  test('is not there with one character, and the message carries no token', async () => {
    const { fake } = setup(undefined, [K1], {}, undefined, {
      tokens: [token(T1, 'ana', 'Pipo Uno'), token(NPC, null, 'Gul')],
    });
    expect(picker()).toBeNull();
    write('Hola');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    expect(written(fake)).toStrictEqual([{ style: 'action', text: 'Hola' }]);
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

  test('starts on the token selected on the board', () => {
    setup(undefined, [K1], {}, undefined, { tokens: pipos, selectedId: T2 });
    expect(picker()?.value).toBe(T2);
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

  test('is not there for an out of character comment, which carries no token', async () => {
    const { fake } = setup(undefined, [K1], {}, undefined, { tokens: pipos });
    fireEvent.click(screen.getByRole('radio', { name: 'Comentario fuera de personaje' }));
    expect(picker()).toBeNull();
    write('Ojo');
    send();
    await waitFor(() => expect(fake.store.rows).toHaveLength(1));
    expect(written(fake)).toStrictEqual([{ style: 'ooc', text: 'Ojo' }]);
  });

  test('is not there while rolling', () => {
    setup(undefined, [K1], {}, undefined, { tokens: pipos });
    fireEvent.click(screen.getByRole('radio', { name: 'Hacer una tirada de dados' }));
    expect(picker()).toBeNull();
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
    const line = (await screen.findByText(/cae inconsciente/)).closest('li') as HTMLElement;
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
    const names = await screen.findAllByText(/^(Orco|Desconocido)$/);
    expect(names.map((node) => node.textContent)).toStrictEqual([name]);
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

  test('is a separator for the day a journey arrives at', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    await fake.store.append({
      campaignId: CAMPAIGN,
      actor: { kind: 'person', userId: 'eva' },
      kind: 'rest',
      body: { what: 'sleepless', day: 2, days: 3, who: [] },
      visibility: 'all',
      audienceUserId: null,
      requestKey: null,
    } as never);
    setup(fake.as('ana'), [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    expect(await screen.findByRole('separator', { name: 'Día 5' })).toBeTruthy();
    expect(screen.getByText('Viaje de 3 días sin dormir, del día 2 al 4.')).toBeTruthy();
  });

  test('is no separator when the day stays: a short rest and a die that was spent', async () => {
    const fake = createFakeGameLog();
    fake.seat(CAMPAIGN, 'ana');
    const line = (body: object) =>
      ({
        campaignId: CAMPAIGN,
        actor: { kind: 'person', userId: 'eva' },
        kind: 'rest',
        body,
        visibility: 'all',
        audienceUserId: null,
        requestKey: null,
      }) as never;
    await fake.store.append(line({ what: 'short', day: 2, who: [{ name: 'Ana' }] }));
    await fake.store.append(line({ what: 'spent', day: 2, who: [{ name: 'Ana', hp: 6, die: 8 }] }));
    setup(fake.as('ana'), [K1], {}, undefined, { now: () => new Date('2027-01-01T12:00:00Z') });
    expect(
      await screen.findByText('Descanso corto del día 2. Pueden gastar dados de golpe: Ana.'),
    ).toBeTruthy();
    expect(screen.getByText('Ana gasta un dado de golpe (d8) y recupera 6 PG.')).toBeTruthy();
    expect(screen.queryByRole('separator', { name: /Día/ })).toBeNull();
  });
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

  test('keeps the separator of the day apart from the ones of the session, and the lines between them', async () => {
    await played();
    const names = screen.getAllByRole('separator').map((item) => item.getAttribute('aria-label'));
    expect(names[0]).toMatch(/^Mensajes de /);
    expect(names.slice(1)).toStrictEqual([
      expect.stringMatching(/^Sesión 3 · /),
      'Fin de la sesión 3',
    ]);
    const list = screen.getByRole('list');
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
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
            label: 'Mara',
            side: 'party',
            defaultPortrait: 'elfo-f-magico',
          },
          { id: T2, ownerId: 'ana', label: 'Zeta', side: 'party' },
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
