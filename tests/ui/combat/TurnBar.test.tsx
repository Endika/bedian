import { cleanup, render, screen, within } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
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

const ME = 'a0000000-0000-4000-8000-0000000000a1';
const resources: Resources = {
  movementFeet: 30,
  movementLeftFeet: 30,
  action: true,
  bonus: true,
  reaction: true,
  holdReaction: false,
  threats: [],
  attacksLeft: 1,
  features: [],
};

const combat = (): CombatState => ({
  view: combatView([
    entry({ current: true, mine: true, tokenIds: [ME], label: 'Aldara', resources }),
  ]),
  error: null,
  busy: false,
  endTurn: async () => {},
  act: async () => null,
  holdReaction: async () => {},
  start: async () => null,
  end: async () => null,
});

const show = (cellFeet: number | null) =>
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
        combat={combat()}
        tokens={[boardToken({ id: ME, side: 'party', ownerId: 'u1', characterId: 'c1' })]}
        selectedId={null}
        userId="u1"
        isGm={false}
        unit="m"
        cellFeet={cellFeet}
        sheetSaved={null}
        onAim={() => {}}
      />
    </ServicesProvider>,
  );

describe('the bar of the turn before the board has told how long a cell is', () => {
  test('is there, with all but «Atacar», which needs the distances', () => {
    show(null);
    const group = screen.getByRole('group', { name: 'Tu turno' });
    expect(
      within(group)
        .getAllByRole('button')
        .map((one) => one.textContent),
    ).toStrictEqual(['Esprintar', 'Destrabarse', 'Esquivar', 'Más…']);
    expect(within(group).getByText('Mueve 9 m')).toBeTruthy();
  });

  test('has «Atacar» once the board has told it', () => {
    show(5);
    expect(screen.getByRole('button', { name: /^Atacar/ })).toBeTruthy();
  });

  test('has only the filled button on «Atacar»', () => {
    show(5);
    const group = screen.getByRole('group', { name: 'Tu turno' });
    const filled = within(group)
      .getAllByRole('button')
      .filter((one) => !one.classList.contains('button-quiet'));
    expect(filled).toHaveLength(1);
    expect(filled[0]?.textContent).toMatch(/^Atacar/);
  });
});
