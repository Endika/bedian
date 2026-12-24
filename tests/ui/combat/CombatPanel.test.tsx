import { cleanup, render, screen, waitFor, within } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { Services } from '../../../src/application/services';
import { createSpeakers } from '../../../src/application/table/speakers';
import { CombatPanel } from '../../../src/ui/combat/CombatPanel';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { boardToken } from '../../server/board/boardFixtures';

class FakeImage {
  onload: (() => void) | null = null;
  set src(value: string) {
    this.address = value;
    queueMicrotask(() => this.onload?.());
  }
  get src() {
    return this.address;
  }
  address = '';
}

beforeEach(() => {
  vi.stubGlobal('Image', FakeImage);
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ASSET = 'b0000000-0000-4000-8000-0000000000a1';

const assets = {
  signUrls: async (ids: readonly string[]) => ({
    ok: true,
    value: {
      urls: Object.fromEntries(ids.map((id) => [id, `https://files/${id}`])),
      expiresAt: '',
    },
  }),
};

const aria = boardToken({
  id: 'p1',
  side: 'party',
  label: 'Aria',
  hpCurrent: 8,
  hpMax: 20,
  portraitAssetId: ASSET,
  conditions: ['prone'],
});
const goblin = boardToken({
  id: 'g1',
  side: 'foe',
  ownerId: null,
  label: 'Goblin',
  hpState: 'down',
});
const ogre = boardToken({
  id: 'o1',
  side: 'foe',
  ownerId: null,
  label: 'Ogro',
  hpState: 'down',
});
const tokens = [aria, goblin, ogre];
const speakers = createSpeakers({ seats: [], tokens, viewerId: 'u1' });

function show(entries: Parameters<typeof combatView>[0], whole = false) {
  render(
    <ServicesProvider services={{ assets } as unknown as Services}>
      <CombatPanel combat={combatView(entries)} tokens={tokens} whole={whole} speakers={speakers} />
    </ServicesProvider>,
  );
}

const order = [
  entry({ position: 1, label: 'Aria', tokenIds: ['p1'], initiative: 17, mine: true }),
  entry({
    position: 2,
    label: 'Goblin',
    side: 'foe',
    tokenIds: ['g1', 'g2', 'g3'],
    count: 3,
    initiative: 12,
    current: true,
  }),
  entry({ position: 3, label: null, side: null, count: 0, initiative: null }),
];

describe('the panel of the combat', () => {
  test('has the round as its title', () => {
    show(order);
    const region = screen.getByRole('region', { name: 'Combate Asalto 2' });
    expect(within(region).getByRole('heading', { level: 2 }).textContent).toBe('Combate Asalto 2');
  });

  test('lists the order, with who has the turn marked and «(tú)» on the own slot', () => {
    show(order);
    const rows = screen
      .getAllByRole('listitem')
      .filter((item) => item.classList.contains('combat-row'));
    expect(rows).toHaveLength(3);
    expect(rows.map((row) => row.getAttribute('aria-current'))).toStrictEqual([null, 'step', null]);
    expect(rows[0]?.textContent).toContain('Aria (tú)');
    expect(rows[1]?.textContent).not.toContain('(tú)');
  });

  test('does not call the person by a companion that the AI plays for them', () => {
    show([
      entry({ position: 1, label: 'Aria', tokenIds: ['p1'], mine: true, controller: 'companion' }),
    ]);
    expect(screen.queryByText('(tú)')).toBeNull();
  });

  test('names a group with its count and a slot not seen «Desconocido», with a question mark', () => {
    show(order);
    expect(screen.getByText('Goblin (3)')).toBeTruthy();
    const unseen = screen.getByText('Desconocido').closest('li') as HTMLElement;
    expect(unseen.querySelector('.combat-portrait')?.textContent).toBe('?');
    expect(unseen.dataset.side).toBe('unseen');
    expect(unseen.querySelector('.combat-initiative')).toBeNull();
  });

  test('says the initiative of a slot that has one', () => {
    show(order);
    expect(screen.getByText('17').closest('.combat-initiative')?.textContent).toBe('Iniciativa 17');
  });

  test('says the state of the hit points, and the numbers with a bar where they are read', () => {
    show([...order, entry({ position: 4, label: 'Ogro', side: 'foe', tokenIds: ['o1'] })]);
    const rows = document.querySelectorAll('.combat-row');
    expect(rows[0]?.querySelector('.combat-hp')?.getAttribute('data-state')).toBe('bloodied');
    expect(rows[0]?.querySelector('.combat-hp-word')?.textContent).toBe('Muy mal · 8/20 PG');
    const fill = rows[0]?.querySelector('.combat-hp-fill') as HTMLElement;
    expect(fill.style.width).toBe('40%');
    expect(rows[3]?.querySelector('.combat-hp-word')?.textContent).toBe('Fuera de combate');
    expect(rows[3]?.querySelector('.combat-hp-bar')).toBeNull();
    expect(rows[1]?.querySelector('.combat-hp')).toBeNull();
    expect(rows[2]?.querySelector('.combat-hp')).toBeNull();
  });

  test('says the conditions in words for who cannot see their codes', () => {
    show(order);
    const conditions = document.querySelector('.combat-conditions') as HTMLElement;
    expect(within(conditions).getByText('Derribado').className).toBe('visually-hidden');
    expect(within(conditions).getByText('De').getAttribute('aria-hidden')).toBe('true');
    expect(document.querySelectorAll('.combat-conditions')).toHaveLength(1);
  });

  test('wears the portrait when it has loaded, and the initial before', async () => {
    show(order);
    const first = document.querySelector('.combat-portrait') as HTMLElement;
    expect(first.textContent).toBe('A');
    await waitFor(() =>
      expect(first.querySelector('img')?.getAttribute('src')).toBe(`https://files/${ASSET}`),
    );
    expect(first.querySelector('img')?.getAttribute('alt')).toBe('');
    expect(first.getAttribute('aria-hidden')).toBe('true');
  });

  test('tints the portrait like the chat does, and gold for a slot it cannot place', () => {
    show(order);
    const tints = [...document.querySelectorAll('.combat-portrait')].map((p) =>
      p.getAttribute('data-tint'),
    );
    expect(tints).toStrictEqual([speakers.ofToken('p1').tint, speakers.ofToken('g1').tint, 'gm']);
    expect(tints[1]).toBe('gm');
  });

  test('scrolls its list to the slot that has the turn, and not the page', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockReturnValue(300);
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(40);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(100);
    show(order);
    expect((document.querySelector('ol.combat-order') as HTMLElement).scrollTop).toBe(240);
  });

  test('scrolls sideways too, when the order is a strip', () => {
    vi.spyOn(HTMLElement.prototype, 'offsetLeft', 'get').mockReturnValue(500);
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(60);
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(200);
    show(order);
    expect((document.querySelector('ol.combat-order') as HTMLElement).scrollLeft).toBe(360);
  });

  test('leaves the list alone when nobody has the turn', () => {
    show(order.map((slot) => ({ ...slot, current: false })));
    expect((document.querySelector('ol.combat-order') as HTMLElement).scrollTop).toBe(0);
  });
});
