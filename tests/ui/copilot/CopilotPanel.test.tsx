import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { BoardGateway } from '../../../src/application/board/BoardGateway';
import type { Services } from '../../../src/application/services';
import { CopilotPanel } from '../../../src/ui/copilot/CopilotPanel';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { createFakeCopilot } from '../../fakes/fakeCopilot';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';

afterEach(cleanup);

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';

const summary = (active: boolean) => ({
  id: BOARD,
  name: 'Sala',
  version: 1,
  createdAt: '',
  active,
});

function setup(active = true, onApproved?: () => void) {
  const copilot = createFakeCopilot();
  const tableEvents = createFakeTableEvents();
  const board = {
    listBoards: async () => ({ ok: true as const, value: [summary(active)] }),
  } as unknown as BoardGateway;
  const view = render(
    <ServicesProvider services={{ copilot, board, tableEvents } as unknown as Services}>
      <CopilotPanel campaignId={CAMPAIGN} {...(onApproved ? { onApproved } : {})} />
    </ServicesProvider>,
  );
  return { copilot, tableEvents, view };
}

const ask = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
  return screen.findByRole('heading', { name: 'Propuesta pendiente' });
};

describe('asking for a proposal', () => {
  test('asks for the active board with what the gm wrote, and shows the proposal open to edit', async () => {
    const { copilot } = setup();
    fireEvent.input(screen.getByLabelText('¿Qué ha pasado en la mesa?'), {
      target: { value: '  Ana abre la puerta  ' },
    });
    const heading = await ask();
    expect(copilot.calls).toContain(`ask:${BOARD}:Ana abre la puerta`);
    expect(screen.getByText('Para: «Ana abre la puerta»')).toBeTruthy();
    expect((screen.getByLabelText('Narración') as HTMLTextAreaElement).value).toBe(
      'La puerta cruje.',
    );
    expect(screen.getByRole('status').textContent).toBe(
      'La propuesta está lista: revísala antes de que la vea la mesa.',
    );
    await waitFor(() => expect(document.activeElement).toBe(heading));
    expect((screen.getByLabelText('¿Qué ha pasado en la mesa?') as HTMLTextAreaElement).value).toBe(
      '',
    );
  });

  test('asks with no input when the gm wrote nothing', async () => {
    const { copilot } = setup();
    await ask();
    expect(copilot.calls).toContain(`ask:${BOARD}:`);
  });

  test('says who speaks and what comes with the proposal', async () => {
    const { copilot } = setup();
    copilot.next = {
      blocks: [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 't1', text: 'Alto.' },
      ],
      calls: [
        { id: 'c1', name: 'move_token', args: { tokenId: 't1', x: 2, y: 3 } },
        { id: 'c2', name: 'request_roll', args: { dice: '1d20', reason: 'Oír', visibility: 'gm' } },
      ],
      names: { t1: 'Mara' },
    };
    await ask();
    expect(screen.getByLabelText('Mara')).toBeTruthy();
    const list = screen.getByRole('heading', { name: 'Se hará al aprobarla' })
      .nextElementSibling as HTMLElement;
    expect([...list.querySelectorAll('li')].map((item) => item.textContent)).toStrictEqual([
      'Mover a Mara a la casilla (2, 3)',
      'Tirar 1d20 para «Oír», en secreto',
    ]);
  });

  test('without a board for the group it says to take one and asks for nothing', async () => {
    const { copilot } = setup(false);
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Lleva primero un tablero/);
    expect(copilot.calls.some((call) => call.startsWith('ask:'))).toBe(false);
  });

  test('boards that cannot be read are told as no board', async () => {
    const copilot = createFakeCopilot();
    const board = {
      listBoards: async () => ({ ok: false as const, error: 'network' as const }),
    } as unknown as BoardGateway;
    const tableEvents = createFakeTableEvents();
    render(
      <ServicesProvider services={{ copilot, board, tableEvents } as unknown as Services}>
        <CopilotPanel campaignId={CAMPAIGN} />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Lleva primero un tablero/);
  });

  test('a proposal that cannot be read back after asking is not shown, but the gm is told it is ready', async () => {
    const { copilot } = setup();
    copilot.pending = async () => ({ ok: false, error: 'network' });
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('status')).textContent).toMatch(/La propuesta está lista/);
    expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull();
  });

  test('a failure is told in the narrator voice and nothing is shown', async () => {
    const { copilot } = setup();
    copilot.failure = 'invalid_reply';
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/farfullado/);
    expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull();
  });

  test('an AI that cannot answer now is told as such, and nothing is shown', async () => {
    const { copilot } = setup();
    copilot.failure = 'unavailable';
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /no está disponible ahora mismo/,
    );
    expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull();
  });

  test('a spent budget says when it comes back', async () => {
    const { copilot } = setup();
    copilot.failure = 'out_of_budget';
    copilot.scope = 'daily';
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/Vuelve mañana/);
  });

  test('while it is asking the button says so and a second click does nothing', async () => {
    const { copilot } = setup();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const ask = copilot.ask;
    copilot.ask = async (request) => {
      await held;
      return ask(request);
    };
    fireEvent.click(screen.getByRole('button', { name: 'Pedir una propuesta' }));
    const busy = await screen.findByRole('button', { name: 'Pensando…' });
    expect(busy.getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(busy);
    await act(async () => release());
    await screen.findByRole('heading', { name: 'Propuesta pendiente' });
    expect(copilot.calls.filter((call) => call.startsWith('ask:'))).toHaveLength(1);
  });

  test('a proposal that was already waiting is shown on arrival', async () => {
    const copilot = createFakeCopilot();
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    render(
      <ServicesProvider
        services={
          { copilot, board: {}, tableEvents: createFakeTableEvents() } as unknown as Services
        }
      >
        <CopilotPanel campaignId={CAMPAIGN} />
      </ServicesProvider>,
    );
    expect(await screen.findByRole('heading', { name: 'Propuesta pendiente' })).toBeTruthy();
    expect(document.activeElement?.tagName).toBe('BODY');
  });
});

describe('the round of the table', () => {
  test('a notice of the turn brings the proposal the AI has just made', async () => {
    const { copilot, tableEvents } = setup();
    await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
    expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull();
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    tableEvents.emit(CAMPAIGN, { kind: 'turn' });
    expect(await screen.findByRole('heading', { name: 'Propuesta pendiente' })).toBeTruthy();
  });

  test('a notice of something else does not ask again', async () => {
    const { copilot, tableEvents } = setup();
    await waitFor(() => expect(tableEvents.watching(CAMPAIGN)).toBe(1));
    const before = copilot.calls.length;
    tableEvents.emit(CAMPAIGN, { kind: 'seats' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(copilot.calls).toHaveLength(before);
  });
});

describe('deciding', () => {
  test('tells the table once an approval went through, so that the turn it gives the AI is asked for', async () => {
    const approved = vi.fn();
    setup(true, approved);
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await waitFor(() => expect(approved).toHaveBeenCalledTimes(1));
  });

  test('approving as it is sends no texts, publishes and clears the panel', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull(),
    );
    expect(copilot.calls).toContain('approve:p1:-');
    expect(copilot.narrations_[0]?.edited).toBe(false);
    expect(screen.getByRole('status').textContent).toBe('Publicado en la mesa.');
    expect(document.activeElement?.id).toBe('copilot-input');
  });

  test('approving with the text corrected sends every text as it stands', async () => {
    const { copilot } = setup();
    copilot.next = {
      blocks: [
        { kind: 'narration', text: 'La puerta cruje.' },
        { kind: 'speech', speakerId: 't1', text: 'Alto.' },
      ],
      names: { t1: 'Mara' },
    };
    await ask();
    fireEvent.input(screen.getByLabelText('Narración'), {
      target: { value: 'La puerta se abre.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls).toContain('approve:p1:La puerta se abre.|Alto.');
    expect(copilot.narrations_[0]?.edited).toBe(true);
  });

  test('says what each call came to after approving', async () => {
    const { copilot } = setup();
    copilot.reports = [
      { id: 'c1', name: 'move_token', ok: true, data: {} },
      { id: 'c2', name: 'request_roll', ok: false, code: 'rate_limited', data: {} },
    ];
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    const results = await screen.findByRole('list', { name: 'Lo que ha pasado al aprobar' });
    expect([...results.querySelectorAll('li')].map((item) => item.textContent)).toStrictEqual([
      'Ficha movida.',
      'No se pudo hacer la tirada: se han hecho demasiadas tiradas seguidas.',
    ]);
  });

  test('a paragraph left empty is not sent: it is told and focused', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.input(screen.getByLabelText('Narración'), { target: { value: '   ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(
      /Ningún párrafo puede quedarse vacío/,
    );
    expect(document.activeElement?.id).toBe('copilot-text-0');
    expect(copilot.calls.some((call) => call.startsWith('approve:'))).toBe(false);
  });

  test('a proposal that is gone is told, and the gm may try again', async () => {
    const { copilot } = setup();
    await ask();
    copilot.failure = 'not_found';
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    expect((await screen.findByRole('alert')).textContent).toMatch(/ya no está pendiente/);
    expect(screen.getByRole('heading', { name: 'Propuesta pendiente' })).toBeTruthy();
    copilot.failure = null;
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(screen.queryByText(/ya no está pendiente/)).toBeNull();
  });

  test('discarding throws the proposal away and says so', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    await waitFor(() =>
      expect(screen.queryByRole('heading', { name: 'Propuesta pendiente' })).toBeNull(),
    );
    expect(copilot.calls).toContain('discard:p1');
    expect(copilot.narrations_).toHaveLength(0);
    expect(screen.getByRole('status').textContent).toBe('Propuesta descartada.');
  });

  test('a discard that fails is told and keeps the proposal', async () => {
    const { copilot } = setup();
    await ask();
    copilot.failure = 'network';
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    expect((await screen.findByRole('alert')).textContent).not.toBe('');
    expect(screen.getByRole('heading', { name: 'Propuesta pendiente' })).toBeTruthy();
  });

  test('while one decision is running the other buttons do nothing', async () => {
    const { copilot } = setup();
    await ask();
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    const approve = copilot.approve;
    copilot.approve = async (approval) => {
      await held;
      return approve(approval);
    };
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Descartar' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aprobar y publicar' }));
    await act(async () => release());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls.filter((call) => call.startsWith('approve:'))).toHaveLength(1);
    expect(copilot.calls.some((call) => call.startsWith('discard:'))).toBe(false);
  });

  test('the text the gm is typing survives the panel looking again', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.input(screen.getByLabelText('Narración'), { target: { value: 'Mi versión' } });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() =>
      expect(copilot.calls.filter((call) => call === 'pending').length).toBeGreaterThan(1),
    );
    expect((screen.getByLabelText('Narración') as HTMLTextAreaElement).value).toBe('Mi versión');
  });

  test('a newer proposal replaces the text of the older one', async () => {
    const { copilot } = setup();
    await ask();
    copilot.next = { blocks: [{ kind: 'narration', text: 'Otra cosa.' }] };
    await copilot.ask({ campaignId: CAMPAIGN, boardId: BOARD });
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() =>
      expect((screen.getByLabelText('Narración') as HTMLTextAreaElement).value).toBe('Otra cosa.'),
    );
  });
});

describe('removing a block', () => {
  const twoBlocks = {
    blocks: [
      { kind: 'narration' as const, text: 'La puerta cruje.' },
      { kind: 'speech' as const, speakerId: 't1', text: 'Alto.' },
    ],
    names: { t1: 'Mara' },
  };
  const approveButton = () => screen.getByRole('button', { name: 'Aprobar y publicar' });

  test('each block offers its own button, worded for what it is', async () => {
    const { copilot } = setup();
    copilot.next = twoBlocks;
    await ask();
    expect(screen.getAllByRole('button', { name: 'Quitar este párrafo' })).toHaveLength(1);
    expect(screen.getAllByRole('button', { name: 'Quitar esta frase' })).toHaveLength(1);
  });

  test('a removed paragraph collapses, focuses undo, and is sent as null', async () => {
    const { copilot } = setup();
    copilot.next = twoBlocks;
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    expect(screen.queryByLabelText('Narración')).toBeNull();
    expect(document.activeElement?.id).toBe('copilot-undo-0');
    const told = document.activeElement?.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(told)?.textContent).toBe('Párrafo 1 quitado');
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls).toContain('approve:p1:<removed>|Alto.');
    expect(copilot.narrations_[0]?.blocks).toStrictEqual([
      { kind: 'speech', speakerId: 't1', text: 'Alto.' },
    ]);
    expect(copilot.narrations_[0]?.edited).toBe(true);
  });

  test('a removed line of speech is told as a phrase', async () => {
    const { copilot } = setup();
    copilot.next = twoBlocks;
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar esta frase' }));
    expect(screen.getByText('Frase 2 quitada')).toBeTruthy();
    expect(screen.queryByText(/^Párrafo \d+ quitado$/)).toBeNull();
    expect(document.activeElement?.id).toBe('copilot-undo-1');
  });

  test('undoing brings back the text as it was, edited, and focuses it', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.input(screen.getByLabelText('Narración'), { target: { value: 'Mi versión' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    expect((screen.getByLabelText('Narración') as HTMLTextAreaElement).value).toBe('Mi versión');
    expect(document.activeElement?.id).toBe('copilot-text-0');
    expect(screen.queryByText(/^Párrafo \d+ quitado$/)).toBeNull();
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls).toContain('approve:p1:Mi versión');
  });

  test('undoing a removal leaves the proposal as proposed, so nothing is sent as edited', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.click(screen.getByRole('button', { name: 'Deshacer' }));
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls).toContain('approve:p1:-');
  });

  test('typing in one block keeps the removed marks of the others', async () => {
    const { copilot } = setup();
    copilot.next = twoBlocks;
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.input(screen.getByLabelText('Mara'), { target: { value: 'Quieto.' } });
    expect(screen.getByText(/^Párrafo \d+ quitado$/)).toBeTruthy();
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(copilot.calls).toContain('approve:p1:<removed>|Quieto.');
  });

  test('the removed marks survive the panel looking again', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    document.dispatchEvent(new Event('visibilitychange'));
    await waitFor(() =>
      expect(copilot.calls.filter((call) => call === 'pending').length).toBeGreaterThan(1),
    );
    expect(screen.getByText(/^Párrafo \d+ quitado$/)).toBeTruthy();
  });

  test('a removed block that was left empty does not stop the approval', async () => {
    const { copilot } = setup();
    copilot.next = twoBlocks;
    await ask();
    fireEvent.input(screen.getByLabelText('Narración'), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.narrations_).toHaveLength(1));
    expect(screen.queryByRole('alert')?.textContent).toBe('');
  });

  test('with everything removed and no calls it says nothing is left and sends nothing', async () => {
    const { copilot } = setup();
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.click(approveButton());
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No queda nada que publicar: deshaz algún párrafo o descarta la propuesta.',
    );
    expect(document.activeElement?.id).toBe('copilot-undo-0');
    expect(copilot.calls.some((call) => call.startsWith('approve:'))).toBe(false);
  });

  test('with everything removed but calls waiting it approves with no narration', async () => {
    const { copilot } = setup();
    copilot.next = {
      blocks: [{ kind: 'narration', text: 'La puerta cruje.' }],
      calls: [{ id: 'c1', name: 'move_token', args: { tokenId: 't1', x: 2, y: 3 } }],
      names: { t1: 'Mara' },
    };
    await ask();
    fireEvent.click(screen.getByRole('button', { name: 'Quitar este párrafo' }));
    fireEvent.click(approveButton());
    await waitFor(() => expect(copilot.calls).toContain('approve:p1:<removed>'));
    expect(copilot.narrations_[0]?.blocks).toStrictEqual([]);
  });
});

describe('what the panel is', () => {
  test('a labelled section with the input described by its hint', () => {
    setup();
    const section = screen.getByRole('region', { name: 'Propuestas del copiloto' });
    const input = within(section).getByLabelText('¿Qué ha pasado en la mesa?');
    expect(input.getAttribute('aria-describedby')).toBe('copilot-input-hint');
    expect(input.getAttribute('maxlength')).toBe('500');
  });
});
