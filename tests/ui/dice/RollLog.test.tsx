import { cleanup, render, screen, within } from '@testing-library/preact';
import { afterEach, expect, test } from 'vitest';
import { RollLog } from '../../../src/ui/dice/RollLog';
import { rollMessage } from './fixtures';

afterEach(cleanup);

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
