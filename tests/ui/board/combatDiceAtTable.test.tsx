import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { type Call, recordingContext } from '../maps/fakeContext';
import { chatLines, dice, fightWorld, later, scenes } from './fightWorld';

class FakeImage {
  naturalWidth = 1000;
  naturalHeight = 800;
  onload: (() => void) | null = null;
  set src(_: string) {
    queueMicrotask(() => this.onload?.());
  }
}

vi.setConfig({ testTimeout: 30_000 });

beforeEach(() => {
  localStorage.clear();
  const ctx: Call = recordingContext() as never;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('Image', FakeImage);
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} })),
  );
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
  Reflect.deleteProperty(document, 'hidden');
});

const label = () => document.querySelector('.die-overlay .flat-die-value')?.textContent;

/** The die lands (it is flat here, and takes a moment), and then the scene starts. */
const settle = () => later(1200);

describe.each([
  ['a player', 'player'],
  ['the owner of the campaign', 'gm'],
] as const)('the d20 of an attack, seen by %s', (_who, role) => {
  test('lands with the number of the line, and then the arrow flies and the chat tells it', async () => {
    const t = await fightWorld(role);
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    expect(dice()).toHaveLength(1);
    expect(label()).toBe(String(t.natural(made)));
    expect(scenes()).toBe(0);
    expect(chatLines()).toBe(0);
    await settle();
    expect(scenes()).toBe(1);
    await later(300);
    expect(chatLines()).toBeGreaterThan(0);
    await later(4000);
    expect(scenes()).toBe(0);
  });

  test('is thrown once, however many times the table is asked again', async () => {
    const t = await fightWorld(role);
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    await settle();
    await later(4000);
    expect(dice()).toHaveLength(0);
    await t.tell('rolls');
    await t.tell('events');
    document.dispatchEvent(new Event('visibilitychange'));
    await later(6000);
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBe(0);
  });
});

describe('what was not lived is not thrown', () => {
  test('a table that is opened again tells the fight at once and throws no die', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    await settle();
    await later(4000);
    cleanup();
    await t.open();
    await later(1500);
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBe(0);
    expect(chatLines()).toBe(2);
  });

  test('a fight that came while the page was hidden is told at once and throws no die', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => true });
    document.dispatchEvent(new Event('visibilitychange'));
    const made = await t.roll();
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    Object.defineProperty(document, 'hidden', { configurable: true, get: () => false });
    document.dispatchEvent(new Event('visibilitychange'));
    await t.tell('rolls', 500);
    await t.tell('events', 500);
    await later(1500);
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBe(0);
    expect(chatLines()).toBe(2);
  });
});

describe('the order of the roll and its line', () => {
  test('a line that comes first waits for the roll, so the die still lands before the arrow', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    expect(scenes()).toBe(0);
    await t.tell('rolls');
    expect(dice()).toHaveLength(1);
    expect(scenes()).toBe(0);
    await settle();
    expect(scenes()).toBe(1);
  });

  test('a roll that never comes lets the arrow fly without a die, and the chat tells the line', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    await t.attack({ rollId: 'missing', natural: 12 });
    await t.tell('events');
    expect(chatLines()).toBe(0);
    await later(1000);
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBe(1);
    await later(300);
    expect(chatLines()).toBeGreaterThan(0);
  });

  test('a roll that never gets a line is thrown as any other once the wait is over', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    await t.roll();
    await t.tell('rolls');
    expect(dice()).toHaveLength(0);
    await later(1000);
    expect(dice()).toHaveLength(1);
  });
});

describe('what has no die', () => {
  test('the roll of damage is a number, and the d20 is the only die of the attack', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const hit = await t.roll();
    const damage = await t.roll('1d6');
    await t.tell('rolls');
    await t.attack({ rollId: hit.id, natural: t.natural(hit), damageRollId: damage.id });
    await t.tell('events');
    expect(dice()).toHaveLength(1);
    await settle();
    await later(3000);
    expect(dice()).toHaveLength(0);
    expect(document.querySelectorAll('.roll-card').length).toBeGreaterThan(1);
  });

  test('a line of the master alone, seen as the party, draws nothing from its roll', async () => {
    const t = await fightWorld('gm');
    await t.open();
    await t.begin();
    fireEvent.change(screen.getByRole('combobox', { name: 'Ver como' }), {
      target: { value: 'party' },
    });
    await later(500);
    const made = await t.roll('1d20', 'gm');
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made), visibility: 'gm' });
    await t.tell('events');
    await later(2000);
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBe(0);
  });

  test('that same line, seen from the master place, throws the die from its secret', async () => {
    const t = await fightWorld('gm');
    await t.open();
    await t.begin();
    const made = await t.roll('1d20', 'gm');
    const secret = await t.diceStore.as(t.owner).readSecret(made.id);
    const natural = secret.ok && secret.value ? (secret.value.result.dice[0]?.value ?? 0) : 0;
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural, visibility: 'gm' });
    await t.tell('events');
    await later(300);
    expect(dice()).toHaveLength(1);
    expect(label()).toBe(String(natural));
  });

  test('a sealed roll that says another number than its line is logged with its secret, and not thrown', async () => {
    const t = await fightWorld('gm');
    await t.open();
    await t.begin();
    const made = await t.roll('1d20', 'gm');
    const secret = await t.diceStore.as(t.owner).readSecret(made.id);
    const natural = secret.ok && secret.value ? (secret.value.result.dice[0]?.value ?? 0) : 0;
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: natural + 1, visibility: 'gm' });
    await t.tell('events');
    await later(1500);
    expect(dice()).toHaveLength(0);
    expect(document.querySelectorAll('.roll-card')).toHaveLength(1);
  });

  test('a sealed roll stays sealed for a player, and the arrow flies with no die', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll('1d20', 'gm');
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: 11, who: null });
    await t.tell('events');
    await later(1500);
    expect(dice()).toHaveLength(0);
    expect(document.querySelector('.roll-card-total')).toBeNull();
  });

  test('a line that says another number than the roll throws no die', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) + 1 });
    await t.tell('events');
    await later(1500);
    expect(dice()).toHaveLength(0);
  });
});

describe('the chat', () => {
  test('is never kept waiting for longer than four seconds', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll();
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    vi.spyOn(Element.prototype, 'getBoundingClientRect');
    await t.tell('events');
    expect(chatLines()).toBe(0);
    await later(4300);
    expect(chatLines()).toBeGreaterThan(0);
  });
});

describe('several attacks in a row', () => {
  test('that come together go without a die, and every scene is played and told', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const rolls = [await t.roll(), await t.roll(), await t.roll()];
    await t.tell('rolls');
    for (const made of rolls) await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    expect(dice()).toHaveLength(0);
    expect(scenes()).toBeGreaterThan(0);
    await later(8000);
    expect(scenes()).toBe(0);
    expect(chatLines()).toBe(6);
  });

  test('that come one after the other each have their die', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    for (const turn of [1, 2]) {
      const made = await t.roll();
      await t.tell('rolls');
      await t.attack({ rollId: made.id, natural: t.natural(made) });
      await t.tell('events');
      expect(dice()).toHaveLength(1);
      await settle();
      await later(3000);
      expect(chatLines()).toBe(2 * turn);
    }
  });
});

describe('advantage', () => {
  test('is thrown as the die that was kept, which is the number of the line', async () => {
    const t = await fightWorld('player');
    await t.open();
    await t.begin();
    const made = await t.roll('2d20kh1');
    await t.tell('rolls');
    await t.attack({ rollId: made.id, natural: t.natural(made) });
    await t.tell('events');
    expect(dice()).toHaveLength(1);
    expect(label()).toBe(String(t.natural(made)));
  });
});
