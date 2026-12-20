import { act, screen } from '@testing-library/preact';
import { vi } from 'vitest';
import type { RollMessage, RollVisibility } from '../../../src/application/dice/RollMessage';
import { createFakeDiceStore } from '../../fakes/fakeDice';
import { createFakeGameLog } from '../../fakes/fakeGameLog';
import { createFakeSound } from '../../fakes/fakeSound';
import { createFakeTableEvents } from '../../fakes/fakeTableEvents';
import { renderApp } from '../renderApp';
import { type TableWorld, tableWorld, USER } from './tableWorld';

const A = 'b0000000-0000-4000-8000-00000000000a';
const ALDARA = 'a0000000-0000-4000-8000-0000000000a1';
const ORCO = 'a0000000-0000-4000-8000-0000000000f1';
const OWNER = 'owner';

const aldara = { token_id: ALDARA, name: 'Aldara' };
const orco = { token_id: ORCO, name: 'Orco' };

export type AttackLine = {
  rollId: string;
  natural?: number;
  who?: typeof aldara | null;
  twin?: string;
  visibility?: 'all' | 'gm';
  damageRollId?: string;
  outcome?: 'hit' | 'miss' | 'crit';
};

/** A table of a fight: who runs it signs the rolls, as the server does, and the lines come as the group or the master reads them. */
export async function fightWorld(role: 'gm' | 'player', face?: number) {
  const world: TableWorld = await tableWorld(role, [{ id: A, name: 'La cripta' }]);
  const gameLog = createFakeGameLog();
  gameLog.seat(world.campaignId, USER, role);
  const tableEvents = createFakeTableEvents();
  const diceStore = createFakeDiceStore(face === undefined ? {} : { rng: { nextInt: () => face } });
  const sound = createFakeSound();
  const owner = role === 'gm' ? USER : OWNER;
  diceStore.rolls.addMember(world.campaignId, owner, 'gm');
  if (role === 'player') diceStore.rolls.addMember(world.campaignId, USER, 'player');
  let keys = 0;

  const roll = async (
    spec = '1d20',
    visibility: RollVisibility = 'public',
  ): Promise<RollMessage> => {
    keys += 1;
    const made = await diceStore.as(owner).roll({
      campaignId: world.campaignId,
      spec,
      purpose: 'Ataque',
      requestKey: `c0000000-0000-4000-8000-${String(keys).padStart(12, '0')}`,
      visibility,
    });
    if (!made.ok) throw new Error(made.error);
    return made.value;
  };
  const natural = (made: RollMessage): number => {
    const dice = made.result?.dice ?? [];
    return (dice.find((die) => !die.discarded) ?? dice[0])?.value ?? 0;
  };

  const append = (kind: string, body: object, visibility: 'all' | 'gm') =>
    gameLog.store.append({
      campaignId: world.campaignId,
      visibility,
      audienceUserId: null,
      requestKey: null,
      actor: { kind: 'ai_gm' },
      kind,
      body,
    } as never);

  const attack = async ({
    rollId,
    natural: landed = 10,
    who = aldara,
    twin,
    visibility = 'all',
    damageRollId,
    outcome = 'hit',
  }: AttackLine) => {
    await append(
      'combat_roll',
      {
        roll_id: rollId,
        what: 'attack',
        who,
        spec: '1d20+5',
        total: landed + 5,
        natural: landed,
        target: orco,
        outcome,
        range: 'ranged',
        ...(damageRollId
          ? {
              damage: {
                roll_id: damageRollId,
                spec: '1d6',
                total: 5,
                damage_type_id: 'piercing',
              },
            }
          : {}),
        ...(twin ? { twin } : {}),
      },
      visibility,
    );
    await append(
      'combat_effect',
      { what: 'damage', who: orco, by: who ?? aldara, amount: 5, ...(twin ? { twin } : {}) },
      visibility,
    );
  };

  const mount = () =>
    renderApp(`/bedian/campanas/${world.campaignId}/mesa`, {
      auth: world.auth,
      campaigns: world.campaignStore.as(USER),
      board: world.gateway,
      seats: world.seats,
      gameLog: gameLog.as(USER),
      dice: diceStore.as(USER),
      sound,
      tableEvents,
    });
  const tell = (kind: 'rolls' | 'events', ms = 200) =>
    act(async () => {
      tableEvents.emit(world.campaignId, { kind });
      await vi.advanceTimersByTimeAsync(ms);
    });
  /** The fight starts: its first line is in the record before any attack. */
  const begin = async () => {
    await append(
      'combat',
      { combat_id: 'e0000000-0000-4000-8000-000000000001', step: 'start', round: 1 },
      'all',
    );
    await tell('events', 400);
  };
  const open = async () => {
    mount();
    await screen.findByRole('application');
    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });
  };
  return {
    sound,
    world,
    gameLog,
    diceStore,
    owner,
    roll,
    natural,
    attack,
    mount,
    tell,
    begin,
    open,
    tableEvents,
  };
}

export const later = (ms: number) =>
  act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });

export const dice = () => document.querySelectorAll('.die-overlay:not([hidden]) .flat-die');
export const scenes = () => document.querySelectorAll('.effect-layer .fx-scene').length;
/** The lines of the chat that tell what happened in the fight, not where it began. */
export const chatLines = () =>
  document.querySelectorAll('.chat-log .chat-combat:not(.chat-combat-marker)').length;
