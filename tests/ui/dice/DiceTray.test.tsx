import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  DiceError,
  DiceGateway,
  DiceResult,
  RollRequest,
} from '../../../src/application/dice/DiceGateway';
import type { RollMessage } from '../../../src/application/dice/RollMessage';
import type { Services } from '../../../src/application/services';
import { DiceTray } from '../../../src/ui/dice/DiceTray';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { isLocked, rollMessage } from './fixtures';

afterEach(cleanup);

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';

const UNUSED: Omit<DiceGateway, 'roll'> = {
  reveal: async () => ({ ok: false, error: 'unknown' }),
  readSecret: async () => ({ ok: true, value: null }),
  listTable: async () => ({ ok: true, value: [] }),
  tableDieColors: async () => ({ ok: true, value: {} }),
  exportMine: async () => ({ ok: true, value: [] }),
  exportSecretsMine: async () => ({ ok: true, value: [] }),
};

function setup(
  replies: DiceResult<RollMessage>[] = [{ ok: true, value: rollMessage() }],
  isGm = false,
  allowPhysical = false,
) {
  const requests: RollRequest[] = [];
  const queue = [...replies];
  const dice: DiceGateway = {
    async roll(request) {
      requests.push(request);
      return queue.shift() ?? { ok: true, value: rollMessage() };
    },
    ...UNUSED,
  };
  const handlers = { onStart: vi.fn(), onResult: vi.fn(), onFail: vi.fn() };
  let counter = 0;
  const newKey = vi.fn(() => `key-${++counter}`);
  const view = (disabled = false, allow = allowPhysical) => (
    <ServicesProvider services={{ dice } as unknown as Services}>
      <DiceTray
        campaignId={CAMPAIGN}
        isGm={isGm}
        allowPhysical={allow}
        disabled={disabled}
        newKey={newKey}
        {...handlers}
      />
    </ServicesProvider>
  );
  const rendered = render(view());
  return { requests, ...handlers, newKey, rendered, view };
}

const type = (label: string, value: string) =>
  fireEvent.input(screen.getByLabelText(label), { target: { value } });

describe('quick buttons', () => {
  test.each([4, 6, 8, 10, 12, 20, 100])('the d%i button rolls one such die', async (sides) => {
    const { requests, onStart } = setup();
    fireEvent.click(screen.getByRole('button', { name: `Tirar un d${sides}` }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toEqual({
      campaignId: CAMPAIGN,
      spec: `1d${sides}`,
      purpose: '',
      requestKey: 'key-1',
      visibility: 'public',
    });
    expect(onStart).toHaveBeenCalledWith(`1d${sides}`);
  });

  test('are labelled d4 to d100 in that order', () => {
    setup();
    const group = screen.getByRole('group', { name: 'Dados rápidos' });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'd4',
      'd6',
      'd8',
      'd10',
      'd12',
      'd20',
      'd100',
    ]);
  });

  test('advantage rolls two d20 and keeps the highest', async () => {
    const { requests } = setup();
    fireEvent.click(screen.getByRole('button', { name: /^Tirar con ventaja/ }));
    await waitFor(() => expect(requests[0]?.spec).toBe('2d20kh1'));
  });

  test('disadvantage rolls two d20 and keeps the lowest', async () => {
    const { requests } = setup();
    fireEvent.click(screen.getByRole('button', { name: /^Tirar con desventaja/ }));
    await waitFor(() => expect(requests[0]?.spec).toBe('2d20kl1'));
    const group = screen.getByRole('group', { name: 'Ventaja y desventaja' });
    expect([...group.querySelectorAll('button')].map((b) => b.textContent)).toEqual([
      'Ventaja',
      'Desventaja',
    ]);
  });
});

describe('the notation form', () => {
  test('rolls what is typed, trimmed, with the purpose', async () => {
    const { requests, onResult } = setup();
    type('Notación', '  2d20kh1+5>=15 ');
    type('¿Para qué es?', '  Ataque con la maza ');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar' }));
    await waitFor(() => expect(onResult).toHaveBeenCalledWith(rollMessage()));
    expect(requests).toEqual([
      {
        campaignId: CAMPAIGN,
        spec: '2d20kh1+5>=15',
        purpose: 'Ataque con la maza',
        requestKey: 'key-1',
        visibility: 'public',
      },
    ]);
  });

  test('sends the purpose with a quick button too', async () => {
    const { requests } = setup();
    type('¿Para qué es?', 'Salvación');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d20' }));
    await waitFor(() => expect(requests[0]?.purpose).toBe('Salvación'));
  });

  test('limits the notation to 64 characters and the purpose to 80', () => {
    setup();
    expect((screen.getByLabelText('Notación') as HTMLInputElement).maxLength).toBe(64);
    expect((screen.getByLabelText('¿Para qué es?') as HTMLInputElement).maxLength).toBe(80);
  });

  test('shows examples of the notation in the field', () => {
    setup();
    expect(screen.getByLabelText('Notación').getAttribute('placeholder')).toBe('1d20+3');
    expect(screen.getByLabelText('Notación').getAttribute('title')).toBe(
      'Por ejemplo: 2d20kh1+5>=15, 1d8+3 o 1d6[6-5-4(3)]',
    );
  });

  test('an empty notation asks for dice without calling the server, and puts the cursor there', () => {
    const { requests, onStart } = setup();
    type('Notación', '   ');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Esos dados no existen ni en la taberna más rara: revisa la notación (por ejemplo, 2d6+3).',
    );
    expect(requests).toEqual([]);
    expect(onStart).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(screen.getByLabelText('Notación'));
  });

  test('submitting with enter rolls too', async () => {
    const { requests } = setup();
    type('Notación', '1d8');
    fireEvent.submit(
      screen.getByRole('button', { name: 'Tirar' }).closest('form') as HTMLFormElement,
    );
    await waitFor(() => expect(requests).toHaveLength(1));
  });
});

describe('errors', () => {
  const MESSAGES: [DiceError, string][] = [
    [
      'invalid_request',
      'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.',
    ],
    [
      'invalid_spec',
      'Esos dados no existen ni en la taberna más rara: revisa la notación (por ejemplo, 2d6+3).',
    ],
    ['not_member', 'Esta mesa no es tuya: no participas en esta campaña.'],
    [
      'conflict',
      'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.',
    ],
    [
      'rate_limited',
      'Has agitado el cubilete demasiado deprisa: espera un momento antes de volver a tirar.',
    ],
    [
      'campaign_full',
      'El registro de la mesa está hasta los topes: esta campaña no admite más tiradas.',
    ],
    ['network', 'Los cuervos mensajeros no llegan: no hay conexión. Inténtalo de nuevo.'],
    [
      'unknown',
      'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.',
    ],
  ];

  test.each(MESSAGES)('%s is shown in the alert and tells the table', async (error, message) => {
    const { onFail, onResult } = setup([{ ok: false, error }]);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(message));
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onResult).not.toHaveBeenCalled();
  });

  test('the alert is empty until something fails, and clears on the next try', async () => {
    setup([
      { ok: false, error: 'network' },
      { ok: true, value: rollMessage() },
    ]);
    expect(screen.getByRole('alert').textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toBe(''));
  });
});

describe('the request key', () => {
  test('is made when the button is pressed, not before', async () => {
    const { newKey } = setup();
    expect(newKey).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(newKey).toHaveBeenCalledTimes(1));
  });

  test('is reused when the same roll is retried after a failure', async () => {
    const { requests, newKey } = setup([
      { ok: false, error: 'network' },
      { ok: false, error: 'unknown' },
      { ok: true, value: rollMessage() },
    ]);
    for (let attempt = 1; attempt <= 3; attempt++) {
      fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
      await waitFor(() => expect(requests).toHaveLength(attempt));
      await waitFor(() =>
        expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
      );
    }
    expect(requests.map((r) => r.requestKey)).toEqual(['key-1', 'key-1', 'key-1']);
    expect(newKey).toHaveBeenCalledTimes(1);
  });

  test('is new for the next roll once one has gone through', async () => {
    const { requests } = setup();
    for (let attempt = 1; attempt <= 2; attempt++) {
      fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
      await waitFor(() => expect(requests).toHaveLength(attempt));
      await waitFor(() =>
        expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
      );
    }
    expect(requests.map((r) => r.requestKey)).toEqual(['key-1', 'key-2']);
  });

  test('is new when the notation changes after a failure', async () => {
    const { requests } = setup([{ ok: false, error: 'network' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d8' }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests.map((r) => r.requestKey)).toEqual(['key-1', 'key-2']);
  });

  test('is new when the purpose changes after a failure', async () => {
    const { requests } = setup([{ ok: false, error: 'network' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    type('¿Para qué es?', 'Otra cosa');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(2));
    expect(requests.map((r) => r.requestKey)).toEqual(['key-1', 'key-2']);
  });

  test('makes a real uuid by default', async () => {
    const requests: RollRequest[] = [];
    const dice: DiceGateway = {
      async roll(request) {
        requests.push(request);
        return { ok: true, value: rollMessage() };
      },
      ...UNUSED,
    };
    render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical={false}
          disabled={false}
          onStart={() => {}}
          onResult={() => {}}
          onFail={() => {}}
        />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.requestKey).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
  });
});

describe('while a roll is on its way or in the air', () => {
  test('every button waits while the request is out', async () => {
    let release: (value: DiceResult<RollMessage>) => void = () => {};
    const dice: DiceGateway = {
      roll: () => new Promise((resolve) => (release = resolve)),
      ...UNUSED,
    };
    render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical={false}
          disabled={false}
          onStart={() => {}}
          onResult={() => {}}
          onFail={() => {}}
        />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(true));
    for (const button of screen.getAllByRole('button')) expect(isLocked(button)).toBe(true);
    release({ ok: true, value: rollMessage() });
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false),
    );
  });

  test('every button waits while the table says so, and not otherwise', () => {
    const { rendered, view } = setup();
    for (const button of screen.getAllByRole('button')) expect(isLocked(button)).toBe(false);
    rendered.rerender(view(true));
    for (const button of screen.getAllByRole('button')) expect(isLocked(button)).toBe(true);
  });
});

describe('focus and status', () => {
  function held() {
    let release: (value: DiceResult<RollMessage>) => void = () => {};
    const requests: RollRequest[] = [];
    const dice: DiceGateway = {
      roll: (request) => {
        requests.push(request);
        return new Promise((resolve) => {
          release = resolve;
        });
      },
      ...UNUSED,
    };
    const handlers = { onStart: vi.fn(), onResult: vi.fn(), onFail: vi.fn() };
    const view = render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical={false}
          disabled={false}
          {...handlers}
        />
      </ServicesProvider>,
    );
    return { requests, release: (v: DiceResult<RollMessage>) => release(v), view, ...handlers };
  }

  test('the pressed button keeps the focus while the roll is out, and is locked with aria-disabled', async () => {
    const { requests, release } = held();
    const button = screen.getByRole('button', { name: 'Tirar un d6' });
    button.focus();
    fireEvent.click(button);
    await waitFor(() => expect(isLocked(button)).toBe(true));
    expect(document.activeElement).toBe(button);
    expect(button.hasAttribute('disabled')).toBe(false);
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(true);
    release({ ok: true, value: rollMessage() });
    await waitFor(() => expect(isLocked(button)).toBe(false));
    expect(document.activeElement).toBe(button);
    expect(requests).toHaveLength(1);
  });

  test('a press on a locked button does nothing', async () => {
    const { requests, onStart, release } = held();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(onStart).toHaveBeenCalledTimes(1));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d8' }));
    fireEvent.submit(
      screen.getByRole('button', { name: 'Tirar' }).closest('form') as HTMLFormElement,
    );
    expect(requests).toHaveLength(1);
    expect(onStart).toHaveBeenCalledTimes(1);
    release({ ok: true, value: rollMessage() });
  });

  test('a press on a button locked by the table does nothing either', () => {
    const { rendered, view, requests, onStart } = setup();
    rendered.rerender(view(true));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    expect(requests).toEqual([]);
    expect(onStart).not.toHaveBeenCalled();
  });

  test('says «Tirando…» in a status while the roll is out, and nothing otherwise, never the result', async () => {
    const { release } = held();
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(status.textContent).toBe('Tirando…'));
    release({ ok: true, value: rollMessage({ total: 17 }) });
    await waitFor(() => expect(status.textContent).toBe(''));
  });

  test('the status is clear after a failure too', async () => {
    const { release } = held();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Tirando…'));
    release({ ok: false, error: 'network' });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
  });

  test('a gateway that throws is told as unknown, tells the table and unlocks', async () => {
    const dice: DiceGateway = {
      roll: async () => {
        throw new Error('boom');
      },
      ...UNUSED,
    };
    const onFail = vi.fn();
    render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical={false}
          disabled={false}
          onStart={() => {}}
          onResult={() => {}}
          onFail={onFail}
        />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'Los dados se han caído debajo de la mesa: no se ha podido tirar. Inténtalo de nuevo.',
      ),
    );
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(isLocked(screen.getByRole('button', { name: 'Tirar' }))).toBe(false);
  });

  test('does not touch its state if it left before the answer', async () => {
    const { release, view } = held();
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Tirando…'));
    act(() => view.unmount());
    release({ ok: true, value: rollMessage() });
    await Promise.resolve();
  });
});

describe('the visibility of a roll', () => {
  const choices = () =>
    screen
      .getAllByRole('radio')
      .map((radio) => [
        radio.parentElement?.textContent?.trim(),
        (radio as HTMLInputElement).checked,
      ]);

  test('is public unless said otherwise, and a player may roll public or for themself only', () => {
    setup();
    expect(screen.getByRole('group', { name: '¿Quién ve el resultado?' })).toBeTruthy();
    expect(choices()).toStrictEqual([
      ['Pública', true],
      ['Solo para mí', false],
    ]);
  });

  test('offers the gm a third choice, for the gm', () => {
    setup(undefined, true);
    expect(choices()).toStrictEqual([
      ['Pública', true],
      ['Solo para mí', false],
      ['Para el máster', false],
    ]);
  });

  test.each([
    ['Solo para mí', 'self'],
    ['Para el máster', 'gm'],
  ])('%s sends visibility %s with the roll', async (label, visibility) => {
    const { requests } = setup(undefined, true);
    fireEvent.click(screen.getByRole('radio', { name: label }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ visibility });
    expect((screen.getByRole('radio', { name: label }) as HTMLInputElement).checked).toBe(true);
  });

  test('goes back to public by choosing it again', async () => {
    const { requests } = setup(undefined, true);
    fireEvent.click(screen.getByRole('radio', { name: 'Solo para mí' }));
    fireEvent.click(screen.getByRole('radio', { name: 'Pública' }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.visibility).toBe('public');
  });

  test('a retry keeps its key, but another visibility is another roll', async () => {
    const { requests } = setup(
      [
        { ok: false, error: 'network' },
        { ok: false, error: 'network' },
      ],
      true,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).not.toBe(''));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Tirar un d6' }))).toBe(false),
    );
    fireEvent.click(screen.getByRole('radio', { name: 'Para el máster' }));
    await waitFor(() => expect(requests).toHaveLength(2));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests.map((request) => request.requestKey)).toEqual(['key-1', 'key-1', 'key-2']);
  });
});

describe('physical dice', () => {
  const faceBox = (label: string) => screen.getByLabelText(label) as HTMLInputElement;
  const setupPhysical = (replies?: DiceResult<RollMessage>[]) => setup(replies, false, true);

  test('are not offered when the table does not allow them', () => {
    setup();
    expect(screen.queryByLabelText(/Dado físico/)).toBeNull();
    expect(screen.queryByRole('group', { name: '¿Qué ha salido en cada dado?' })).toBeNull();
  });

  test('are offered as a switch when it does, off at first with the usual form', () => {
    setupPhysical();
    const box = screen.getByRole('checkbox', { name: /Dado físico/ }) as HTMLInputElement;
    expect(box.checked).toBe(false);
    expect(screen.getByRole('group', { name: '¿Quién ve el resultado?' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Tirar' })).toBeTruthy();
    expect(screen.queryByRole('group', { name: '¿Qué ha salido en cada dado?' })).toBeNull();
  });

  test('ask for one number for each die once the notation is written, labelled by kind and place', () => {
    setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    expect(screen.queryByRole('group', { name: '¿Qué ha salido en cada dado?' })).toBeNull();
    type('Notación', '2d6+1d8');
    const group = screen.getByRole('group', { name: '¿Qué ha salido en cada dado?' });
    expect([...group.querySelectorAll('label')].map((label) => label.textContent)).toEqual([
      'd6 n.º 1',
      'd6 n.º 2',
      'd8 n.º 1',
    ]);
    expect(faceBox('d6 n.º 1').inputMode).toBe('numeric');
    expect(screen.queryByRole('group', { name: '¿Quién ve el resultado?' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Anotar tirada' })).toBeTruthy();
    type('Notación', '1d20');
    expect(screen.queryByLabelText('d6 n.º 1')).toBeNull();
    expect(faceBox('d20 n.º 1')).toBeTruthy();
  });

  test('send the faces, a public roll, and never shake a die', async () => {
    const { requests, onStart, onResult } = setupPhysical([
      { ok: true, value: rollMessage({ source: 'physical', animSeed: 0 }) },
    ]);
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '2d6+3');
    type('¿Para qué es?', 'Daño');
    type('d6 n.º 1', '4');
    type('d6 n.º 2', ' 5 ');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    await waitFor(() => expect(onResult).toHaveBeenCalledTimes(1));
    expect(requests).toEqual([
      {
        campaignId: CAMPAIGN,
        spec: '2d6+3',
        purpose: 'Daño',
        requestKey: 'key-1',
        visibility: 'public',
        faces: [4, 5],
      },
    ]);
    expect(onStart).not.toHaveBeenCalled();
    expect(faceBox('d6 n.º 1').value).toBe('');
  });

  test('send a public roll even if another visibility was chosen before', async () => {
    const { requests } = setup(undefined, true, true);
    fireEvent.click(screen.getByRole('radio', { name: 'Para el máster' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6');
    type('d6 n.º 1', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]?.visibility).toBe('public');
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    expect(
      (screen.getByRole('radio', { name: 'Para el máster' }) as HTMLInputElement).checked,
    ).toBe(true);
  });

  test('refuse a face the die does not have without calling the server, and put the cursor on it', () => {
    const { requests, onFail } = setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6+1d20');
    type('d6 n.º 1', '7');
    type('d20 n.º 1', '20');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    expect(screen.getByText('Este dado no tiene esa cara: un d6 va del 1 al 6.')).toBeTruthy();
    expect(faceBox('d6 n.º 1').getAttribute('aria-invalid')).toBe('true');
    expect(faceBox('d6 n.º 1').getAttribute('aria-describedby')).toBe('dice-face-0-error');
    expect(faceBox('d20 n.º 1').getAttribute('aria-invalid')).toBeNull();
    expect(faceBox('d20 n.º 1').getAttribute('aria-describedby')).toBeNull();
    expect(document.activeElement).toBe(faceBox('d6 n.º 1'));
    expect(requests).toEqual([]);
    expect(onFail).not.toHaveBeenCalled();
    type('d6 n.º 1', '6');
    expect(screen.queryByText(/Este dado no tiene esa cara/)).toBeNull();
  });

  test('ask for the dice that are still empty, and focus the first of them', () => {
    const { requests } = setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '2d6');
    type('d6 n.º 1', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    expect(screen.getByText('Anota lo que ha salido en este dado: un número entero.')).toBeTruthy();
    expect(document.activeElement).toBe(faceBox('d6 n.º 2'));
    expect(requests).toEqual([]);
  });

  test('refuse a notation that is not one, and an empty one', () => {
    const { requests } = setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    for (const notation of ['', 'banana']) {
      type('Notación', notation);
      fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
      expect(screen.getByRole('alert').textContent).toContain('Esos dados no existen');
      expect(document.activeElement).toBe(screen.getByLabelText('Notación'));
    }
    expect(requests).toEqual([]);
  });

  test('the quick buttons write the notation instead of rolling', () => {
    const { requests, onStart } = setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d12' }));
    expect((screen.getByLabelText('Notación') as HTMLInputElement).value).toBe('1d12');
    expect(faceBox('d12 n.º 1')).toBeTruthy();
    expect(requests).toEqual([]);
    expect(onStart).not.toHaveBeenCalled();
  });

  test('tell the answer of the server, and keep what was typed to try again with the same key', async () => {
    const { requests, onFail } = setupPhysical([
      { ok: false, error: 'physical_disabled' },
      { ok: false, error: 'face_out_of_range' },
      { ok: false, error: 'wrong_dice_count' },
    ]);
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6');
    type('d6 n.º 1', '3');
    const submit = () => fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    submit();
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(
        'En esta mesa solo cuentan los dados del servidor.',
      ),
    );
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Anotar tirada' }))).toBe(false),
    );
    submit();
    await waitFor(() => expect(requests).toHaveLength(2));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toContain('Este dado no tiene esa cara'),
    );
    await waitFor(() =>
      expect(isLocked(screen.getByRole('button', { name: 'Anotar tirada' }))).toBe(false),
    );
    type('d6 n.º 1', '4');
    submit();
    await waitFor(() => expect(requests).toHaveLength(3));
    expect(requests.map((request) => request.requestKey)).toEqual(['key-1', 'key-1', 'key-2']);
    expect(faceBox('d6 n.º 1').value).toBe('4');
    expect(onFail).not.toHaveBeenCalled();
  });

  test('say that the roll is being written down while the server answers', async () => {
    let answer: (value: DiceResult<RollMessage>) => void = () => {};
    const dice: DiceGateway = {
      roll: () => new Promise((resolve) => (answer = resolve)),
      ...UNUSED,
    };
    render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical
          disabled={false}
          onStart={() => {}}
          onResult={() => {}}
          onFail={() => {}}
        />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6');
    type('d6 n.º 1', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    expect((await screen.findByRole('status')).textContent).toBe('Anotando…');
    answer({ ok: true, value: rollMessage() });
    await waitFor(() => expect(screen.getByRole('status').textContent).toBe(''));
  });

  test('an unexpected failure is the fallen dice, without shaking a die', async () => {
    const dice: DiceGateway = {
      roll: async () => {
        throw new Error('boom');
      },
      ...UNUSED,
    };
    const onFail = vi.fn();
    render(
      <ServicesProvider services={{ dice } as unknown as Services}>
        <DiceTray
          campaignId={CAMPAIGN}
          isGm={false}
          allowPhysical
          disabled={false}
          onStart={() => {}}
          onResult={() => {}}
          onFail={onFail}
        />
      </ServicesProvider>,
    );
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6');
    type('d6 n.º 1', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Anotar tirada' }));
    await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('caído'));
    expect(onFail).not.toHaveBeenCalled();
  });

  test('go back to the normal form when the table turns the option off', () => {
    const { view, rendered } = setupPhysical();
    fireEvent.click(screen.getByRole('checkbox', { name: /Dado físico/ }));
    type('Notación', '1d6');
    expect(screen.getByRole('button', { name: 'Anotar tirada' })).toBeTruthy();
    rendered.rerender(view(false, false));
    expect(screen.queryByRole('checkbox', { name: /Dado físico/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Tirar' })).toBeTruthy();
    expect(screen.getByRole('group', { name: '¿Quién ve el resultado?' })).toBeTruthy();
  });

  test('a roll that is not physical still shakes and reports its failure', async () => {
    const { onStart, onFail } = setup([{ ok: false, error: 'network' }], false, true);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(onFail).toHaveBeenCalledTimes(1));
    expect(onStart).toHaveBeenCalledWith('1d6');
  });
});
