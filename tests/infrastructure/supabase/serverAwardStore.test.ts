import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import {
  createServerAwardStore,
  type ServerAwardApi,
} from '../../../src/infrastructure/supabase/serverAwardStore';
import { makeCharacter } from '../../domain/character/characterFixtures';

type Reply = { data?: unknown; error?: { code?: string } };

const kaela = makeCharacter({ id: 'k1', name: 'Kaela', coins: { gp: 3 } });
const { schemaVersion, data } = toColumns(kaela);
const SHEET = {
  id: 'k1',
  profile_id: 'srd-5.2',
  schema_version: schemaVersion,
  data,
  updated_at: 't',
  owner_id: 'ana',
};
const BROKEN: Reply = { error: { code: 'x' } };

function store(replies: Partial<Record<string, Reply>> = {}) {
  const asked: unknown[][] = [];
  const defaults: Record<string, Reply> = {
    seat_characters: { data: { character_id: 'k1' } },
    characters: { data: SHEET },
    game_events: { data: [] },
    character_award: { data: 'written' },
  };
  const answer = async (steps: unknown[]) => {
    asked.push(steps);
    const name = steps[0] as string;
    return { data: null, error: null, ...(replies[name] ?? defaults[name]) };
  };
  const query = (steps: unknown[]): object => ({
    select: (columns: string) => query([...steps, columns]),
    eq: (column: string, value: string) => query([...steps, column, value]),
    limit: (count: number) => answer([...steps, count]),
    maybeSingle: () => answer(steps),
  });
  const api = {
    from: (table: string) => query([table]),
    rpc: (fn: string, args: unknown) => answer([fn, args]),
  };
  return { awards: createServerAwardStore(api as unknown as ServerAwardApi), asked };
}

describe('the sheet of an award', () => {
  test('is that of a character that plays in the campaign', async () => {
    const { awards, asked } = store();
    expect(await awards.sheet('c1', 'k1')).toStrictEqual({
      character: kaela,
      profileId: 'srd-5.2',
      ownerId: 'ana',
      updatedAt: 't',
    });
    expect(asked).toStrictEqual([
      [
        'seat_characters',
        'character_id, campaign_seats!inner(campaign_id)',
        'character_id',
        'k1',
        'campaign_seats.campaign_id',
        'c1',
      ],
      ['characters', 'id, profile_id, schema_version, data, updated_at, owner_id', 'id', 'k1'],
    ]);
  });

  test('is none for one that does not play there, is gone or cannot be read', async () => {
    const none = { data: null };
    expect(await store({ seat_characters: none }).awards.sheet('c1', 'k1')).toBeNull();
    expect(await store({ characters: none }).awards.sheet('c1', 'k1')).toBeNull();
    const odd = { data: { ...SHEET, data: {} } };
    expect(await store({ characters: odd }).awards.sheet('c1', 'k1')).toBeNull();
  });

  test('fails when either cannot be asked for', async () => {
    for (const table of ['seat_characters', 'characters']) {
      await expect(store({ [table]: BROKEN }).awards.sheet('c1', 'k1')).rejects.toThrow(
        'award sheet lookup failed',
      );
    }
  });
});

test('an award was made when the record has its key', async () => {
  const { awards, asked } = store();
  expect(await awards.done('c1', 'key')).toBe(false);
  expect(asked).toStrictEqual([
    ['game_events', 'seq', 'campaign_id', 'c1', 'request_key', 'key', 1],
  ]);
  expect(await store({ game_events: { data: [{ seq: 4 }] } }).awards.done('c1', 'key')).toBe(true);
  for (const reply of [BROKEN, { data: null }]) {
    await expect(store({ game_events: reply }).awards.done('c1', 'key')).rejects.toThrow(
      'award lookup failed',
    );
  }
});

describe('writing an award', () => {
  const award = {
    campaignId: 'c1',
    requestKey: 'key',
    character: kaela,
    updatedAt: 't',
    line: { of: 'coins', what: 'po', amount: 3 },
  } as const;

  test('sends only what the character carries, and the line with who got it', async () => {
    const { awards, asked } = store();
    expect(await awards.write(award)).toBe('written');
    const sent = {
      p_campaign: 'c1',
      p_request_key: 'key',
      p_sheet: {
        character_id: 'k1',
        updated_at: 't',
        coins: { gp: 3 },
        equipment: kaela.equipment,
        keepsakes: [],
        spent_slots: {},
      },
      p_body: { who: ['Kaela'], of: 'coins', what: 'po', amount: 3 },
    };
    expect(asked).toStrictEqual([['character_award', sent]]);
    const keepsakes = [{ name: 'Llave', quantity: 1 }];
    await awards.write({ ...award, character: { ...kaela, keepsakes } });
    expect(asked[1]?.[1]).toMatchObject({ p_sheet: { keepsakes } });
    await awards.write({ ...award, castBy: 'ana' });
    expect(asked.pop()).toStrictEqual(['character_award', { ...sent, p_caster: 'ana' }]);
    await awards.write({ ...award, concentrates: { spellId: 'web', level: 3 } });
    expect(asked[2]?.[1]).toMatchObject({
      p_sheet: { concentration: { spell_id: 'web', level: 3 } },
    });
  });

  test('says when a sheet had changed, and fails on anything else', async () => {
    expect(await store({ character_award: { data: 'stale' } }).awards.write(award)).toBe('stale');
    for (const reply of [{ data: 'written', ...BROKEN }, { data: 'what' }]) {
      await expect(store({ character_award: reply }).awards.write(award)).rejects.toThrow(
        'award failed',
      );
    }
  });
});
