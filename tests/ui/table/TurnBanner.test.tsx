import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/preact';
import { afterEach, describe, expect, test } from 'vitest';
import type { Services } from '../../../src/application/services';
import { useCombat } from '../../../src/ui/combat/useCombat';
import { ServicesProvider } from '../../../src/ui/services/ServicesProvider';
import { TurnBanner } from '../../../src/ui/table/TurnBanner';
import { TURN_ERROR, useTurn } from '../../../src/ui/table/useTurn';
import {
  combatView,
  createFakeCombat,
  entry,
  type FakeCombat,
} from '../../fakes/fakeCombatGateway';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { createFakeTurn, type FakeTurn, turnState } from '../../fakes/fakeTurn';

afterEach(cleanup);

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const seats = [{ id: 's1', characters: [{ id: 'c1', name: 'Ada', principal: true }] }];

function Banner({ isGm, quiet }: { isGm: boolean; quiet: boolean }) {
  const turn = useTurn(CAMPAIGN, 'viewer');
  const combat = useCombat(CAMPAIGN, 'party');
  return <TurnBanner turn={turn} isGm={isGm} seats={seats} combat={combat} quiet={quiet} />;
}

function mount(
  turn: FakeTurn,
  isGm = false,
  combat: FakeCombat = createFakeCombat(),
  quiet = false,
) {
  render(
    <ServicesProvider
      services={{ turn, combat, tableEvents: createFakeTableEvents() } as unknown as Services}
    >
      <Banner isGm={isGm} quiet={quiet} />
    </ServicesProvider>,
  );
}

const status = () => screen.getByRole('status');

describe('the banner above the chat', () => {
  test('tells the players it is their turn, with no button', async () => {
    mount(createFakeTurn());
    expect(status().textContent).toBe('Os toca: ¿qué hacéis?');
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('takes no room beside a chat that says the same, unless it asks for something', async () => {
    const region = () => screen.getByRole('region', { name: 'Turno de la mesa' }).className;
    mount(createFakeTurn());
    expect(region()).toBe('turn-banner');
    cleanup();
    mount(createFakeTurn(), false, createFakeCombat(), true);
    expect(region()).toBe('visually-hidden');
    expect(status().textContent).toBe('Os toca: ¿qué hacéis?');
    cleanup();
    mount(createFakeTurn(turnState({ lastError: 'timeout' })), false, createFakeCombat(), true);
    await waitFor(() => expect(region()).toBe('turn-banner'));
  });

  test('says the AI is thinking, and which attempt it is on', async () => {
    mount(createFakeTurn(turnState({ phase: 'gm', gmStep: 'ai', openedBy: 'other', attempts: 1 })));
    await waitFor(() =>
      expect(status().textContent).toBe('El máster está pensando… Reintentando (2 de 3)…'),
    );
  });

  test('names the companion who acts', async () => {
    mount(
      createFakeTurn(turnState({ phase: 'companions', actingSeatId: 's1', openedBy: 'other' })),
    );
    await waitFor(() => expect(status().textContent).toBe('Ada está pensando su turno…'));
  });

  test('offers to try again after a failure, and asks for it', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'timeout' }));
    mount(turn);
    await waitFor(() =>
      expect(status().textContent).toBe(
        'El máster no ha podido responder. Vuestras acciones siguen guardadas.',
      ),
    );
    fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(turn.calls).toContain('retry'));
  });

  test('says there is no AI here, with no button to try again', async () => {
    mount(createFakeTurn(turnState({ lastError: 'not_configured' })));
    await waitFor(() => expect(status().textContent).toBe('La IA no está disponible aquí'));
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('asks the game master to answer, and tells the round when they are done', async () => {
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'person', round: 3 }));
    mount(turn, true);
    await waitFor(() => expect(status().textContent).toBe('Te toca responder'));
    fireEvent.click(screen.getByRole('button', { name: 'He terminado de responder' }));
    await waitFor(() => expect(turn.calls).toContain('end:3'));
  });

  test('tells the players the game master is answering, with no button', async () => {
    mount(createFakeTurn(turnState({ phase: 'gm', gmStep: 'person' })));
    await waitFor(() => expect(status().textContent).toBe('El máster está respondiendo…'));
    expect(screen.queryByRole('button')).toBeNull();
  });

  test('locks the button while the request is on its way, and says when it failed', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'timeout' }));
    mount(turn);
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    turn.failure = 'network';
    fireEvent.click(retry);
    expect((await screen.findByRole('alert')).textContent).toBe(TURN_ERROR);
    expect(retry.getAttribute('aria-disabled')).toBeNull();
  });

  test('a press on a locked button does nothing', async () => {
    const turn = createFakeTurn(turnState({ lastError: 'timeout' }));
    mount(turn);
    const retry = await screen.findByRole('button', { name: 'Reintentar' });
    let release: () => void = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    const original = turn.retry;
    turn.retry = async (id) => {
      await held;
      return original(id);
    };
    fireEvent.click(retry);
    await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBe('true'));
    fireEvent.click(retry);
    release();
    await waitFor(() => expect(retry.getAttribute('aria-disabled')).toBeNull());
    expect(turn.calls.filter((call) => call === 'retry')).toHaveLength(1);
  });

  describe('in a combat', () => {
    const own = combatView([entry({ position: 2, current: true, mine: true })], { round: 4 });

    test('says whose turn it is, and ends the turn that was seen', async () => {
      const combat = createFakeCombat(own);
      mount(createFakeTurn(), false, combat);
      await waitFor(() => expect(status().textContent).toBe('Asalto 4 · Te toca, Aria'));
      fireEvent.click(screen.getByRole('button', { name: 'Terminar turno' }));
      await waitFor(() =>
        expect(combat.calls.some((call) => call.startsWith('end-turn:4:2:'))).toBe(true),
      );
    });

    test('says in Spanish why a turn could not be ended, and keeps the button', async () => {
      const combat = createFakeCombat(own);
      mount(createFakeTurn(), false, combat);
      const end = await screen.findByRole('button', { name: 'Terminar turno' });
      combat.failure = 'not_your_turn';
      fireEvent.click(end);
      expect((await screen.findByRole('alert')).textContent).toBe('No es tu turno.');
      expect(screen.getByRole('button', { name: 'Terminar turno' })).toBeTruthy();
    });

    test('locks the button while the end of the turn is on its way, and ignores a second press', async () => {
      const combat = createFakeCombat(own);
      mount(createFakeTurn(), false, combat);
      const end = await screen.findByRole('button', { name: 'Terminar turno' });
      let release: () => void = () => {};
      const original = combat.endTurn;
      combat.endTurn = async (request) => {
        await new Promise<void>((resolve) => {
          release = resolve;
        });
        return original(request);
      };
      fireEvent.click(end);
      await waitFor(() => expect(end.getAttribute('aria-disabled')).toBe('true'));
      fireEvent.click(end);
      release();
      await waitFor(() => expect(end.getAttribute('aria-disabled')).toBeNull());
      expect(combat.calls.filter((call) => call.startsWith('end-turn'))).toHaveLength(1);
    });

    test('gives the game master the button for a turn that is not theirs', async () => {
      const foes = combatView([entry({ current: true, label: 'Goblin', side: 'foe' })]);
      mount(createFakeTurn(), true, createFakeCombat(foes));
      await waitFor(() => expect(status().textContent).toBe('Asalto 2 · Turno de Goblin'));
      expect(screen.getByRole('button', { name: 'Terminar turno' })).toBeTruthy();
    });
  });
});

describe('when no player is on its feet', () => {
  const QUESTION = /No queda en pie ningún personaje jugador/;
  const asked = async (isGm: boolean, combat = createFakeCombat()) => {
    const turn = createFakeTurn(turnState({ phase: 'gm', gmStep: 'ai', openedBy: 'viewer' }));
    turn.answers = [{ ran: 'none', next: 'ask' }];
    mount(turn, isGm, combat);
    await waitFor(() => expect(status().textContent).toMatch(QUESTION));
    return turn;
  };

  test('lets anybody see the combat go on', async () => {
    const turn = await asked(false);
    expect(status().textContent).toContain('Terminarlo le toca a quien creó la mesa');
    expect(screen.queryByRole('button', { name: 'Terminar el combate' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Seguir viendo' }));
    await waitFor(() => expect(turn.calls).toContain('advance:on'));
    expect(status().textContent).not.toMatch(QUESTION);
  });

  test('lets the game master end it, and says what went wrong', async () => {
    const combat = createFakeCombat();
    const ended: string[] = [];
    combat.end = async (campaignId) => {
      ended.push(campaignId);
      return { ok: false, error: 'unavailable' };
    };
    await asked(true, combat);
    expect(status().textContent).not.toContain('Terminarlo le toca');
    const button = screen.getByRole('button', { name: 'Terminar el combate' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(ended).toStrictEqual([CAMPAIGN]);
  });
});
