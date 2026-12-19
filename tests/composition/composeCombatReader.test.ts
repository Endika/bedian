import { describe, expect, test } from 'vitest';
import { packMap } from '../../src/application/board/mapCodec';
import { composeCombatReader, type GmCompositionDeps } from '../../src/composition/composeGm';
import { openMap } from '../domain/board/moveFixtures';

const OWNER = 'd0000000-0000-4000-8000-000000000001';
const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const COMBAT = 'f0000000-0000-4000-8000-000000000001';
const ARIA = 'a0000000-0000-4000-8000-000000000001';
const GOBLIN = 'a0000000-0000-4000-8000-000000000002';

const done = <T>(data: T) => Promise.resolve({ data, error: null });

const tokenRow = (id: string, overrides: Record<string, unknown>) => ({
  id,
  side: 'party',
  owner_id: null,
  character_id: null,
  x: 1,
  y: 1,
  size: 1,
  category: 'medium',
  label: 'Aria',
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
  hp_current: 9,
  hp_max: 12,
  ...overrides,
});

const combatantRow = (token: string, position: number, controller: string) => ({
  token_id: token,
  position,
  initiative: 20 - position,
  initiative_bonus: 0,
  surprised: false,
  controller,
  seat_id: null,
  moved_feet: 10,
  dashes: 0,
  action_used: false,
  bonus_used: false,
  attacks_made: 0,
  disengaged: false,
  dodging: false,
  reaction_used: false,
});

function admin(inCombat: boolean) {
  const reply: Record<string, unknown> = {
    campaigns: { owner_id: OWNER, profile_id: 'srd-5.2', active_board_id: BOARD },
    campaign_members: { role: 'gm' },
    combats: inCombat
      ? {
          id: COMBAT,
          campaign_id: CAMPAIGN,
          board_id: BOARD,
          round: 2,
          turn_position: 1,
          version: 3,
        }
      : null,
    boards: {
      id: BOARD,
      campaign_id: CAMPAIGN,
      version: 4,
      schema_version: 3,
      background_asset_id: null,
      board_secrets: { data: JSON.parse(JSON.stringify(packMap(openMap(8, 5)))) },
      campaigns: { profile_id: 'srd-5.2', active_board_id: BOARD },
    },
  };
  const lists: Record<string, unknown> = {
    tokens: [
      tokenRow(GOBLIN, { side: 'foe', label: 'Goblin', x: 3, y: 1, hp_current: 7, hp_max: 7 }),
      tokenRow(ARIA, { owner_id: 'u1' }),
    ],
    combatants: [combatantRow(GOBLIN, 1, 'gm'), combatantRow(ARIA, 2, 'player')],
  };
  const from = (table: string) => {
    const chain: Record<string, unknown> = {
      select: () => chain,
      eq: () => (table === 'tokens' ? done(lists.tokens) : chain),
      order: () => done(lists[table]),
      maybeSingle: () => done(reply[table] ?? null),
    };
    return chain;
  };
  return { from } as unknown as GmCompositionDeps['admin'];
}

const reader = (inCombat: boolean) =>
  composeCombatReader(admin(inCombat), { load: async () => null });

describe('the combat reader of the composition', () => {
  test('is none when there is no combat', async () => {
    expect(await reader(false).read(CAMPAIGN, 'gm')).toBeNull();
    expect(await reader(false).read(CAMPAIGN, 'party')).toBeNull();
  });

  test('tells the game master the creatures of the slot in turn, and the order by name', async () => {
    const told = await reader(true).read(CAMPAIGN, 'gm');
    expect(told?.round).toBe(2);
    expect(told?.slots.map(({ name, side, current }) => [name, side, current])).toStrictEqual([
      ['Goblin', 'foe', true],
      ['Aria', 'party', false],
    ]);
    expect(told?.creatures).toMatchObject([
      {
        tokenId: GOBLIN,
        name: 'Goblin',
        hitPoints: { current: 7, max: 7 },
        resources: { movementLeftFeet: 20, action: true },
        sees: [{ tokenId: ARIA, name: 'Aria', feet: 10 }],
      },
    ]);
  });

  test('tells a companion the order it sees and the numbers of no foe', async () => {
    const told = await reader(true).read(CAMPAIGN, 'party');
    expect(told?.slots.map(({ name }) => name)).toStrictEqual(['Goblin', 'Aria']);
    expect(told?.creatures).toStrictEqual([]);
    expect(JSON.stringify(told)).not.toContain('"hitPoints":{"current":7');
  });
});
