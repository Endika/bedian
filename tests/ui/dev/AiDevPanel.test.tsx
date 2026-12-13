import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { BridgeCall, BridgeCallsClient } from '../../../src/infrastructure/ai/bridgeCalls';
import { AiDevPanel, exportName, formatDuration, formatUsd } from '../../../src/ui/dev/AiDevPanel';

afterEach(cleanup);

const OK: BridgeCall = {
  id: 2,
  at: '2026-12-14T10:00:00.000Z',
  model: 'claude-code',
  durationMs: 2500,
  request: {
    context: [
      { kind: 'rules', content: 'LAS REGLAS', cacheable: true },
      { kind: 'scene', content: 'LA ESCENA', cacheable: false },
    ],
    tools: ['roll', 'say'],
  },
  result: { ok: true, narration: [{ kind: 'narration', text: 'Hola' }], toolCalls: [] },
  usage: {
    inputTokens: 1000,
    outputTokens: 200,
    cacheReadTokens: 3000,
    cacheWriteTokens: 400,
    model: 'claude-code',
  },
  raw: 'EL TEXTO EN BRUTO',
  estimate: { sonnet: 9240, haiku: 3080 },
};
const FAILED: BridgeCall = {
  id: 1,
  at: '2026-12-14T09:00:00.000Z',
  model: 'ollama:m',
  durationMs: 40,
  request: { context: [], tools: [] },
  result: { ok: false, error: 'timeout' },
  usage: null,
  raw: null,
  estimate: { sonnet: null, haiku: null },
};

function setup(calls: BridgeCall[] = [OK, FAILED]) {
  let stored = calls;
  const client: BridgeCallsClient = {
    list: vi.fn(async () => stored),
    clear: vi.fn(async () => {
      stored = [];
    }),
  };
  render(<AiDevPanel client={client} />);
  return { client, setStored: (next: BridgeCall[]) => (stored = next) };
}

describe('the formats', () => {
  test('show dollars with four decimals, or a dash without an estimate', () => {
    expect(formatUsd(9240)).toBe('US$ 0.0092');
    expect(formatUsd(0)).toBe('US$ 0.0000');
    expect(formatUsd(null)).toBe('—');
  });

  test('show milliseconds below a second and seconds from one', () => {
    expect(formatDuration(999)).toBe('999 ms');
    expect(formatDuration(1000)).toBe('1.0 s');
    expect(formatDuration(2540)).toBe('2.5 s');
  });

  test('name the export after the instant', () => {
    expect(exportName(new Date('2026-12-14T10:11:12.345Z'))).toBe(
      'ia-llamadas-2026-12-14T10-11-12-345Z.json',
    );
  });
});

describe('the AI panel', () => {
  test('lists the calls in the order it is given, with the model, the duration and the error', async () => {
    setup();
    const items = await screen.findAllByRole('listitem');
    expect(items).toHaveLength(2);
    expect(within(items[0] as HTMLElement).getByText('claude-code')).toBeTruthy();
    expect(within(items[0] as HTMLElement).getByText('2.5 s')).toBeTruthy();
    expect(within(items[1] as HTMLElement).getByText('Error: timeout')).toBeTruthy();
    expect(screen.queryAllByText(/^Error:/)).toHaveLength(1);
    expect(screen.getByRole('list', { name: /más reciente/ })).toBeTruthy();
  });

  test('shows the tokens, the cache and both estimates inside a call', async () => {
    setup();
    const items = await screen.findAllByRole('listitem');
    const first = within(items[0] as HTMLElement);
    expect(first.getByText('entrada 1000 · salida 200')).toBeTruthy();
    expect(first.getByText('leída 3000 · escrita 400')).toBeTruthy();
    expect(first.getByText('Sonnet 4.6: US$ 0.0092 · Haiku 4.5: US$ 0.0031')).toBeTruthy();
    const second = within(items[1] as HTMLElement);
    expect(second.getAllByText('sin datos')).toHaveLength(2);
    expect(second.getByText('Sonnet 4.6: — · Haiku 4.5: —')).toBeTruthy();
  });

  test('shows the request blocks, the raw reply and the structured reply', async () => {
    setup();
    const items = await screen.findAllByRole('listitem');
    const first = within(items[0] as HTMLElement);
    expect(first.getByText('Herramientas: roll, say')).toBeTruthy();
    expect(first.getByText('rules · cacheable')).toBeTruthy();
    expect(first.getByText('scene · no cacheable')).toBeTruthy();
    expect(first.getByText('LAS REGLAS')).toBeTruthy();
    expect(first.getByText('LA ESCENA')).toBeTruthy();
    expect(first.getByText('EL TEXTO EN BRUTO')).toBeTruthy();
    const structured = JSON.stringify(OK.result, null, 2);
    expect(first.getByText(structured, { normalizer: (text) => text }).textContent).toBe(
      structured,
    );
    const second = within(items[1] as HTMLElement);
    expect(second.getByText('Herramientas: ninguna')).toBeTruthy();
    expect(second.getByText('(nada)')).toBeTruthy();
  });

  test('expands a call from the keyboard: it is a details element with a summary', async () => {
    setup();
    const [first] = await screen.findAllByRole('listitem');
    const details = (first as HTMLElement).querySelector('details') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')).toBeTruthy();
  });

  test('says there are no calls yet', async () => {
    setup([]);
    expect(await screen.findByText('Todavía no hay llamadas.')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
    expect((screen.getByRole('button', { name: 'Exportar' }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  test('refreshes on demand', async () => {
    const { client, setStored } = setup([FAILED]);
    await screen.findAllByRole('listitem');
    setStored([OK, FAILED]);
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2));
    expect(client.list).toHaveBeenCalledTimes(2);
  });

  test('clears the calls', async () => {
    const { client } = setup();
    await screen.findAllByRole('listitem');
    fireEvent.click(screen.getByRole('button', { name: 'Vaciar' }));
    expect(await screen.findByText('Todavía no hay llamadas.')).toBeTruthy();
    expect(client.clear).toHaveBeenCalledTimes(1);
  });

  test('says so when the bridge cannot be read, and recovers on refresh', async () => {
    const list = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue([OK]);
    render(<AiDevPanel client={{ list, clear: async () => {} }} />);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'No se pudo leer el puente. ¿Está en marcha, con VITE_GM=bridge?',
    );
    expect(screen.queryByText('Todavía no hay llamadas.')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Actualizar' }));
    await waitFor(() => expect(screen.queryByRole('alert')).toBeNull());
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  test('says so when the bridge cannot be cleared, and keeps the calls', async () => {
    const client: BridgeCallsClient = {
      list: async () => [OK],
      clear: async () => {
        throw new Error('down');
      },
    };
    render(<AiDevPanel client={client} />);
    await screen.findAllByRole('listitem');
    fireEvent.click(screen.getByRole('button', { name: 'Vaciar' }));
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getAllByRole('listitem')).toHaveLength(1);
  });

  describe('exporting', () => {
    const created: Blob[] = [];
    const clicks: { href: string; download: string }[] = [];
    beforeEach(() => {
      created.length = 0;
      clicks.length = 0;
      URL.createObjectURL = (blob: Blob | MediaSource) => {
        created.push(blob as Blob);
        return 'blob:ia';
      };
      URL.revokeObjectURL = vi.fn();
      vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
        this: HTMLAnchorElement,
      ) {
        clicks.push({ href: this.href, download: this.download });
      });
    });
    afterEach(() => vi.restoreAllMocks());

    test('downloads the list as JSON named after the instant', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-12-14T10:11:12.345Z'));
      try {
        setup();
        await screen.findAllByRole('listitem');
        fireEvent.click(screen.getByRole('button', { name: 'Exportar' }));
      } finally {
        vi.useRealTimers();
      }
      expect(clicks).toStrictEqual([
        { href: 'blob:ia', download: 'ia-llamadas-2026-12-14T10-11-12-345Z.json' },
      ]);
      expect(created[0]?.type).toBe('application/json');
      expect(JSON.parse(await (created[0] as Blob).text())).toStrictEqual([OK, FAILED]);
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:ia');
    });
  });
});
