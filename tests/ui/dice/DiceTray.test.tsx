import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type {
  DiceGateway,
  DiceResult,
  RollRequest,
} from '../../../src/application/dice/DiceGateway';
import { diceErrorMessage } from '../../../src/application/dice/messages';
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
  test.each([6, 100])('the d%i button rolls one such die', async (sides) => {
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

  test('warns that the table still reads what a hidden roll is for', () => {
    setup(undefined, true);
    const warning = () => screen.queryByText(/no verá el resultado, pero sí .* para qué/);
    expect(warning()).toBeNull();
    fireEvent.click(screen.getByLabelText('Para el máster'));
    expect(warning()).not.toBeNull();
    fireEvent.click(screen.getByLabelText('Pública'));
    expect(warning()).toBeNull();
  });

  test('limits the notation to 64 characters and the purpose to 80', () => {
    setup();
    expect((screen.getByLabelText('Notación') as HTMLInputElement).maxLength).toBe(64);
    expect((screen.getByLabelText('¿Para qué es?') as HTMLInputElement).maxLength).toBe(80);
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
});

describe('errors', () => {
  test('a refusal is shown in the alert and tells the table', async () => {
    const { onFail, onResult } = setup([{ ok: false, error: 'not_member' }]);
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() =>
      expect(screen.getByRole('alert').textContent).toBe(diceErrorMessage('not_member')),
    );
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

  test('says «Tirando…» in a status while the roll is out, and nothing otherwise, never the result', async () => {
    const { release } = held();
    const status = screen.getByRole('status');
    expect(status.textContent).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Tirar un d6' }));
    await waitFor(() => expect(status.textContent).toBe('Tirando…'));
    release({ ok: true, value: rollMessage({ total: 17 }) });
    await waitFor(() => expect(status.textContent).toBe(''));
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
});
