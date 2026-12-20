import { cleanup, fireEvent, screen } from '@testing-library/preact';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { OpenRoll } from '../../../src/application/dice/RollMessage';
import type { RollerPiece } from '../../../src/application/dice/rollerToken';
import { type Call, recordingContext } from '../maps/fakeContext';
import { fightWorld, later } from './fightWorld';

type Stage = { roll: OpenRoll | null; piece: RollerPiece | null; bringIntoView?: boolean };

const stages: Stage[] = [];

vi.mock('../../../src/ui/dice/DieStage', () => ({
  DieStage: (props: Stage) => {
    stages.push(props);
    return null;
  },
}));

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
  stages.length = 0;
  const ctx: Call = recordingContext() as never;
  vi.useFakeTimers({ shouldAdvanceTime: true });
  vi.stubGlobal('Image', FakeImage);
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
});

const thrown = () => stages.filter(({ roll }) => roll !== null);

describe('the die of an attack on the stage', () => {
  test.each([
    ['a player', 'player'],
    ['the owner', 'gm'],
  ] as const)(
    'goes with the token of the line, not with whoever signed it, for %s',
    async (_who, role) => {
      const t = await fightWorld(role);
      await t.open();
      await t.begin();
      const made = await t.roll();
      await t.tell('rolls');
      await t.attack({ rollId: made.id, natural: t.natural(made) });
      await t.tell('events');
      const last = thrown().at(-1);
      expect(last?.roll?.id).toBe(made.id);
      expect(last?.piece?.label).toBe('Aldara');
      expect(thrown().every(({ bringIntoView }) => bringIntoView === false)).toBe(true);
    },
  );

  test('is the one the person throws that brings the page to the die', async () => {
    const t = await fightWorld('gm');
    await t.open();
    fireEvent.click(await screen.findByRole('button', { name: 'Tirar un d8' }));
    await later(500);
    expect(stages.at(-1)?.bringIntoView).toBe(true);
  });
});
