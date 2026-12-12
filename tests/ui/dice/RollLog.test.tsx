import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, expect, test, vi } from 'vitest';
import type { RollResult } from '../../../src/application/dice/RollMessage';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { computeCommitment } from '../../../src/domain/dice/commitment';
import { RollLog } from '../../../src/ui/dice/RollLog';
import { HASH, rollMessage, SALT, sealedMessage } from './fixtures';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const whoOf = (roll: { actorId: string }) => (roll.actorId === 'user-1' ? 'Ana' : 'Alguien');

test('is the live region that announces new rolls, politely and only additions', () => {
  render(<RollLog rolls={[]} whoOf={whoOf} />);
  const log = screen.getByRole('log', { name: 'Tiradas' });
  expect(log.getAttribute('aria-live')).toBe('polite');
  expect(log.getAttribute('aria-relevant')).toBe('additions');
  expect(screen.getByRole('heading', { level: 2, name: 'Registro de la mesa' })).toBeTruthy();
});

test('says so when nothing has been rolled, and not otherwise', () => {
  const view = render(<RollLog rolls={[]} whoOf={whoOf} />);
  expect(screen.getByText('Aún no ha rodado ningún dado en esta sesión.')).toBeTruthy();
  view.rerender(<RollLog rolls={[rollMessage()]} whoOf={whoOf} />);
  expect(screen.queryByText('Aún no ha rodado ningún dado en esta sesión.')).toBeNull();
});

function cardOf(container: Element) {
  return container.querySelector('.roll-card') as Element;
}

test('a card shows who, what for, the notation, the dice and the big total', () => {
  const { container } = render(
    <RollLog
      rolls={[rollMessage({ purpose: 'Ataque con el hacha', spec: '1d20+5', total: 19 })]}
      whoOf={whoOf}
    />,
  );
  const card = cardOf(container);
  expect(card.querySelector('.roll-card-head strong')?.textContent).toBe('Ana');
  expect(card.querySelector('.roll-card-head span')?.textContent).toBe('Ataque con el hacha');
  expect(card.querySelector('code')?.textContent).toBe('1d20+5');
  expect(card.querySelector('.roll-card-total')?.textContent).toBe('Total: 19');
  expect(within(card as HTMLElement).getByRole('list', { name: 'Dados' }).textContent).toBe(
    '14d20',
  );
});

test('names the roll when it has no purpose', () => {
  const { container } = render(<RollLog rolls={[rollMessage({ purpose: '' })]} whoOf={whoOf} />);
  expect(cardOf(container).querySelector('.roll-card-head span')?.textContent).toBe('Tirada libre');
});

test('asks the caller who rolled', () => {
  const { container } = render(
    <RollLog
      rolls={[rollMessage({ id: 'a', actorId: 'user-1' }), rollMessage({ id: 'b', actorId: 'x' })]}
      whoOf={whoOf}
    />,
  );
  expect(
    [...container.querySelectorAll('.roll-card-head strong')].map((n) => n.textContent),
  ).toEqual(['Ana', 'Alguien']);
});

test('lists the rolls in the order given', () => {
  const { container } = render(
    <RollLog
      rolls={[rollMessage({ id: 'a', total: 3 }), rollMessage({ id: 'b', total: 9 })]}
      whoOf={whoOf}
    />,
  );
  expect([...container.querySelectorAll('.roll-card-total')].map((n) => n.textContent)).toEqual([
    'Total: 3',
    'Total: 9',
  ]);
});

test('strikes through the discarded dice and says so to the screen reader', () => {
  const { container } = render(
    <RollLog
      rolls={[
        rollMessage({
          spec: '2d20kh1',
          dice: [
            { term: 0, sides: 20, value: 7, discarded: true },
            { term: 0, sides: 20, value: 16, discarded: false },
          ],
          total: 16,
        }),
      ]}
      whoOf={whoOf}
    />,
  );
  const [first, second] = [...container.querySelectorAll('.roll-card-dice li')];
  expect(first?.querySelector('s')?.textContent).toBe('7 (descartado)');
  expect(first?.querySelector('small')?.textContent).toBe('d20');
  expect(second?.querySelector('s')).toBeNull();
  expect(second?.textContent).toBe('16d20');
});

test('shows two equal dice as two dice', () => {
  const same = { term: 0, sides: 6, value: 4, discarded: false };
  const { container } = render(
    <RollLog rolls={[rollMessage({ spec: '2d6', dice: [same, same], total: 8 })]} whoOf={whoOf} />,
  );
  expect(container.querySelectorAll('.roll-card-dice li')).toHaveLength(2);
});

test('shows success or failure in words when the roll has a target', () => {
  const { container } = render(
    <RollLog
      rolls={[rollMessage({ id: 'a', success: true }), rollMessage({ id: 'b', success: false })]}
      whoOf={whoOf}
    />,
  );
  const [ok, fail] = [...container.querySelectorAll('.roll-card')];
  expect(ok?.querySelector('.roll-badge')?.textContent).toBe('éxito');
  expect(ok?.querySelector('.roll-badge')?.getAttribute('data-ok')).toBe('true');
  expect(fail?.querySelector('.roll-badge')?.textContent).toBe('fallo');
  expect(fail?.querySelector('.roll-badge')?.getAttribute('data-ok')).toBe('false');
});

test('shows no verdict badge when there is nothing to judge', () => {
  const { container } = render(<RollLog rolls={[rollMessage()]} whoOf={whoOf} />);
  expect(container.querySelector('.roll-badge')).toBeNull();
  expect(cardOf(container).getAttribute('data-hit')).toBeNull();
});

test.each([
  ['hits', 'golpea'],
  ['hits-if-slow', 'golpea si es lento'],
  ['miss', 'falla'],
] as const)('shows the hit verdict %s as «%s»', (hit, label) => {
  const { container } = render(
    <RollLog rolls={[rollMessage({ spec: '1d6[6-5-4(3)]', hit })]} whoOf={whoOf} />,
  );
  const badge = container.querySelector('.roll-badge');
  expect(badge?.textContent).toBe(label);
  expect(badge?.getAttribute('data-hit')).toBe(hit);
  expect(cardOf(container).getAttribute('data-hit')).toBe(hit);
});

test('shows both the success and the hit verdict', () => {
  const { container } = render(
    <RollLog rolls={[rollMessage({ success: true, hit: 'hits' })]} whoOf={whoOf} />,
  );
  expect([...container.querySelectorAll('.roll-badge')].map((n) => n.textContent)).toEqual([
    'éxito',
    'golpea',
  ]);
});

const SECRET_RESULT: RollResult = {
  dice: [{ term: 0, sides: 20, value: 17, discarded: false }],
  total: 17,
  success: null,
  hit: null,
};

async function committed(visibility: 'gm' | 'self' = 'gm') {
  const commitment = await computeCommitment(
    webCryptoSha256,
    'roll-1',
    '1d20',
    SECRET_RESULT,
    SALT,
  );
  return sealedMessage({ visibility, commitment });
}

test('a sealed roll is a card that says it is hidden and shows no result at all', () => {
  const { container } = render(<RollLog rolls={[sealedMessage()]} whoOf={whoOf} />);
  const card = cardOf(container);
  expect(card.textContent).toContain('Tirada oculta');
  expect(card.querySelector('.roll-card-dice')).toBeNull();
  expect(card.querySelector('.roll-card-total')).toBeNull();
  expect(card.getAttribute('data-sealed')).toBe('');
  expect(card.querySelector('.roll-card-head strong')?.textContent).toBe('Ana');
  expect(card.querySelector('code')?.textContent).toBe('1d20');
});

test('the live region announces a sealed roll as hidden and carries no number from it', () => {
  render(<RollLog rolls={[sealedMessage({ purpose: 'Trampa' })]} whoOf={whoOf} />);
  const log = screen.getByRole('log', { name: 'Tiradas' });
  expect(log.textContent).toContain('Tirada oculta');
  expect(log.textContent).not.toMatch(/\b(14|17)\b/);
  expect(log.textContent).not.toContain('Total');
  expect(log.textContent).not.toContain('(descartado)');
});

test('a sealed roll says «Sellada» with an icon and no result to check', async () => {
  const { container } = render(<RollLog rolls={[sealedMessage()]} whoOf={whoOf} />);
  const seal = await waitFor(() => {
    const found = container.querySelector('.roll-seal');
    expect(found?.textContent).toContain('Sellada');
    return found as Element;
  });
  expect(seal.getAttribute('data-seal')).toBe('sealed');
  expect(seal.querySelector('svg')).not.toBeNull();
  expect(seal.textContent).not.toContain('comprobada');
});

test('the person who may read the secret sees the result and an «Oculta» badge, checked against the seal', async () => {
  const roll = await committed();
  const { container } = render(
    <RollLog
      rolls={[roll]}
      whoOf={whoOf}
      secrets={{ 'roll-1': { rollId: 'roll-1', result: SECRET_RESULT, salt: SALT } }}
    />,
  );
  const card = cardOf(container);
  expect(card.querySelector('.roll-card-total')?.textContent).toBe('Total: 17');
  expect(card.textContent).not.toContain('Tirada oculta');
  const badges = [...card.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim());
  expect(badges).toContain('Oculta');
  await waitFor(() =>
    expect(card.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('verified'),
  );
  expect(card.querySelector('.roll-seal')?.textContent).toContain('Sellada y comprobada');
});

test('a secret that does not match the seal is shown as «Manipulada»', async () => {
  const roll = await committed();
  const { container } = render(
    <RollLog
      rolls={[roll]}
      whoOf={whoOf}
      secrets={{
        'roll-1': { rollId: 'roll-1', result: { ...SECRET_RESULT, total: 18 }, salt: SALT },
      }}
    />,
  );
  await waitFor(() =>
    expect(container.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('tampered'),
  );
  expect(container.querySelector('.roll-seal')?.textContent).toContain('Manipulada');
  expect(container.querySelector('.roll-seal svg')).not.toBeNull();
});

test('a revealed roll shows its public result and is checked with its public salt', async () => {
  const roll = { ...(await committed()), result: SECRET_RESULT, salt: SALT };
  const { container } = render(<RollLog rolls={[roll]} whoOf={whoOf} />);
  expect(cardOf(container).querySelector('.roll-card-total')?.textContent).toBe('Total: 17');
  expect(
    [...cardOf(container).querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim()),
  ).not.toContain('Oculta');
  await waitFor(() =>
    expect(container.querySelector('.roll-seal')?.textContent).toContain('Sellada y comprobada'),
  );
});

test('a revealed roll that does not match its commitment is «Manipulada» for everyone', async () => {
  const roll = { ...sealedMessage({ commitment: HASH }), result: SECRET_RESULT, salt: SALT };
  const { container } = render(<RollLog rolls={[roll]} whoOf={whoOf} />);
  await waitFor(() =>
    expect(container.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('tampered'),
  );
});

test('says it is checking until the hash is back', () => {
  const roll = { ...sealedMessage(), result: SECRET_RESULT, salt: SALT };
  const { container } = render(<RollLog rolls={[roll]} whoOf={whoOf} />);
  expect(container.querySelector('.roll-seal')?.textContent).toBe('Comprobando…');
});

test('a public roll has no seal and no reveal button', () => {
  const { container } = render(
    <RollLog rolls={[rollMessage()]} whoOf={whoOf} isGm onReveal={() => {}} />,
  );
  expect(container.querySelector('.roll-seal')).toBeNull();
  expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
});

test('the gm gets a «Revelar» button on a sealed gm roll, and pressing it asks to reveal that roll', () => {
  const onReveal = vi.fn();
  const roll = sealedMessage();
  render(<RollLog rolls={[roll]} whoOf={whoOf} isGm onReveal={onReveal} />);
  fireEvent.click(screen.getByRole('button', { name: /Revelar/ }));
  expect(onReveal).toHaveBeenCalledWith(roll);
});

test('the button is not there for a player, for a self roll, or once revealed', async () => {
  const revealed = { ...(await committed()), result: SECRET_RESULT, salt: SALT };
  const view = render(<RollLog rolls={[sealedMessage()]} whoOf={whoOf} onReveal={() => {}} />);
  expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
  view.rerender(
    <RollLog
      rolls={[sealedMessage({ visibility: 'self' })]}
      whoOf={whoOf}
      isGm
      onReveal={() => {}}
    />,
  );
  expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
  view.rerender(<RollLog rolls={[revealed]} whoOf={whoOf} isGm onReveal={() => {}} />);
  expect(screen.queryByRole('button', { name: /Revelar/ })).toBeNull();
});

test('pressing «Revelar» without a handler does nothing and does not fail', () => {
  render(<RollLog rolls={[sealedMessage()]} whoOf={whoOf} isGm />);
  fireEvent.click(screen.getByRole('button', { name: /Revelar/ }));
  expect(screen.getByText('Tirada oculta')).toBeTruthy();
});

test('a sealed card nobody can read has no «Oculta» badge: that is for whoever sees the secret', () => {
  const { container } = render(<RollLog rolls={[sealedMessage()]} whoOf={whoOf} secrets={{}} />);
  expect(
    [...container.querySelectorAll('.roll-badge')].map((n) => n.textContent?.trim()),
  ).not.toContain('Oculta');
});

test('a roll that changes under the same id is checked again at once, not shown with the old verdict', async () => {
  const roll = { ...(await committed()), result: SECRET_RESULT, salt: SALT };
  const view = render(<RollLog rolls={[roll]} whoOf={whoOf} />);
  await waitFor(() =>
    expect(view.container.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('verified'),
  );
  view.rerender(
    <RollLog rolls={[{ ...roll, result: { ...SECRET_RESULT, total: 3 } }]} whoOf={whoOf} />,
  );
  expect(view.container.querySelector('.roll-seal')?.textContent).toBe('Comprobando…');
  await waitFor(() =>
    expect(view.container.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('tampered'),
  );
});

test.each([
  ['has no WebCrypto', () => vi.stubGlobal('crypto', {})],
  [
    'fails to hash',
    () =>
      vi.stubGlobal('crypto', {
        subtle: {
          digest: async () => {
            throw new Error('no');
          },
        },
      }),
  ],
])(
  'a browser that %s says it cannot check, and does not call the roll tampered',
  async (_name, break_) => {
    const roll = { ...sealedMessage({ commitment: HASH }), result: SECRET_RESULT, salt: SALT };
    break_();
    const { container } = render(<RollLog rolls={[roll]} whoOf={whoOf} />);
    await waitFor(() =>
      expect(container.querySelector('.roll-seal')?.getAttribute('data-seal')).toBe('unavailable'),
    );
    const seal = container.querySelector('.roll-seal');
    expect(seal?.textContent).toContain('No se puede comprobar aquí');
    expect(seal?.querySelector('svg')).not.toBeNull();
    expect(seal?.textContent).not.toContain('Manipulada');
    vi.unstubAllGlobals();
  },
);

test('a physical roll says «dado físico» in words with a hand icon, and a server roll does not', () => {
  const { container } = render(
    <RollLog
      rolls={[
        rollMessage({ id: 'p', source: 'physical', animSeed: 0, spec: '2d6', total: 9 }),
        rollMessage({ id: 's', spec: '1d20' }),
      ]}
      whoOf={whoOf}
    />,
  );
  const [physical, server] = [...container.querySelectorAll('.roll-card')] as HTMLElement[];
  const badge = physical?.querySelector('.roll-physical') as HTMLElement;
  expect(badge.textContent?.trim()).toBe('dado físico');
  expect(badge.querySelector('svg.icon')?.getAttribute('aria-hidden')).toBe('true');
  expect(physical?.getAttribute('data-source')).toBe('physical');
  expect(physical?.querySelector('.roll-card-total')?.textContent).toBe('Total: 9');
  expect(server?.querySelector('.roll-physical')).toBeNull();
  expect(server?.getAttribute('data-source')).toBeNull();
  expect(within(server as HTMLElement).queryByText(/dado físico/)).toBeNull();
});

test('a physical roll is a public card: no seal, no reveal button, and it is announced in the log', () => {
  render(<RollLog rolls={[rollMessage({ source: 'physical', animSeed: 0 })]} whoOf={whoOf} isGm />);
  const log = screen.getByRole('log', { name: 'Tiradas' });
  expect(within(log).getByText('dado físico')).toBeTruthy();
  expect(within(log).queryByRole('button')).toBeNull();
  expect(log.textContent).not.toContain('Sellada');
});
