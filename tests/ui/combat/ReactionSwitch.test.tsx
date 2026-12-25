import { cleanup, fireEvent, render, screen } from '@testing-library/preact';
import { afterEach, describe, expect, test, vi } from 'vitest';
import type { Resources } from '../../../src/application/combat/CombatGateway';
import type { Services } from '../../../src/application/services';
import { TurnBar } from '../../../src/ui/combat/TurnBar';
import type { CombatState } from '../../../src/ui/combat/useCombat';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { combatView, entry } from '../../fakes/fakeCombatGateway';
import { createFakeProfiles } from '../../fakes/fakeProfiles';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { boardToken } from '../../server/board/boardFixtures';

afterEach(cleanup);

const resources = (holdReaction: boolean): Resources => ({
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction,
  threats: [],
  attacksLeft: 1,
  features: [],
});

const aria = boardToken({ id: 'a', label: 'Aria', side: 'party', ownerId: 'u1' });
const bran = boardToken({ id: 'b', label: 'Bran', side: 'party', ownerId: 'u2' });

function show(options: {
  current: 'a' | 'b';
  held?: boolean;
  isGm?: boolean;
  busy?: boolean;
  tokens?: ReturnType<typeof boardToken>[];
  selectedId?: string | null;
}) {
  const holdReaction = vi.fn(async () => {});
  const combat: CombatState = {
    view: combatView([
      entry({
        position: 1,
        current: options.current === 'a',
        mine: true,
        tokenIds: ['a'],
        resources: resources(options.held ?? false),
      }),
      entry({
        position: 2,
        current: options.current === 'b',
        mine: options.isGm ?? false,
        tokenIds: ['b'],
        resources: resources(false),
        controller: options.isGm ? 'gm' : 'player',
      }),
    ]),
    error: null,
    busy: options.busy ?? false,
    endTurn: async () => {},
    act: async () => null,
    holdReaction,
    start: async () => null,
    end: async () => null,
  };
  render(
    <ServicesProvider
      services={
        {
          characters: {},
          profiles: createFakeProfiles(),
          tableEvents: createFakeTableEvents(),
        } as unknown as Services
      }
    >
      <TurnBar
        campaignId="c1"
        combat={combat}
        tokens={options.tokens ?? [aria, bran]}
        selectedId={options.selectedId ?? null}
        userId="u1"
        isGm={options.isGm ?? false}
        unit="m"
        cellFeet={5}
        sheetSaved={null}
        onAim={() => {}}
      />
    </ServicesProvider>,
  );
  return holdReaction;
}

const box = () => screen.getByRole('checkbox', { name: /^Reservar reacción/ }) as HTMLInputElement;

describe('the switch to keep the reaction', () => {
  test('is in the bar of the turn of the person, off at first', () => {
    show({ current: 'a' });
    expect(box().checked).toBe(false);
    expect(screen.queryByText(/No atacará/)).toBeNull();
  });

  test('is there out of turn too, and says what it does once it is on', () => {
    show({ current: 'b', held: true });
    expect(screen.queryByRole('group', { name: 'Tu turno' })).toBeNull();
    expect(box().checked).toBe(true);
    expect(screen.getByText(/No atacará a quien se aleje de su alcance/)).toBeTruthy();
  });

  test('asks the server to keep the reaction, and to stop keeping it', () => {
    const hold = show({ current: 'a' });
    fireEvent.click(box());
    expect(hold).toHaveBeenCalledWith('a', true);
    cleanup();
    const stop = show({ current: 'a', held: true });
    fireEvent.click(box());
    expect(stop).toHaveBeenCalledWith('a', false);
  });

  test('does nothing while another request is on its way', () => {
    const hold = show({ current: 'a', busy: true });
    fireEvent.click(box());
    expect(hold).not.toHaveBeenCalled();
    expect(box().checked).toBe(false);
  });

  test('names the creature when the game master decides for several, and follows the one selected', () => {
    const hold = show({ current: 'a', isGm: true, selectedId: 'b' });
    const named = screen.getByRole('checkbox', { name: /Reservar reacción: Bran/ });
    fireEvent.click(named);
    expect(hold).toHaveBeenCalledWith('b', true);
  });

  test('is not there for a person who controls none of the creatures of the order', () => {
    show({ current: 'b', tokens: [bran] });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
