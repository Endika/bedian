import { describe, expect, test } from 'vitest';
import { toColumns } from '../../../src/application/character/characterDto';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import {
  createServerGiftStore,
  type ServerGiftApi,
} from '../../../src/infrastructure/supabase/serverGiftStore';
import { classLevels, makeCharacter } from '../../domain/character/characterFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';

type Reply = { data?: unknown; error?: { code?: string } };

const { schemaVersion, data } = toColumns(
  makeCharacter({
    id: 'k1',
    name: 'Kaela',
    classes: [classLevels('fighter', 3), classLevels('wizard', 2)],
  }),
);
const SHEET = {
  id: 'k1',
  profile_id: 'srd-5.2',
  schema_version: schemaVersion,
  data,
  updated_at: 't',
};
const SEAT = { campaign_seats: { campaigns: { title: 'La mina', profile_id: 'srd-5.2' } } };

function store(replies: { seat?: Reply; sheet?: Reply; give?: Reply } = {}) {
  const asked: unknown[][] = [];
  const query = (steps: unknown[], reply: Reply): object => ({
    select: (columns: string) => query([...steps, columns], reply),
    eq: (column: string, value: string) => query([...steps, column, value], reply),
    maybeSingle: async () => {
      asked.push(steps);
      return { data: null, error: null, ...reply };
    },
  });
  const api = {
    from: (table: string) =>
      query(
        [table],
        table === 'characters'
          ? (replies.sheet ?? { data: SHEET })
          : (replies.seat ?? { data: SEAT }),
      ),
    rpc: async (...call: unknown[]) => {
      asked.push(call);
      return { data: null, error: null, ...replies.give };
    },
  };
  return { gifts: createServerGiftStore(api as unknown as ServerGiftApi), asked };
}

describe('who receives a gift', () => {
  test('is a character that sits at the table, with all its levels', async () => {
    const { gifts, asked } = store();
    expect(await gifts.recipient('c1', 'k1')).toStrictEqual({
      name: 'Kaela',
      level: 5,
      profileId: 'srd-5.2',
      campaignTitle: 'La mina',
    });
    expect(asked).toStrictEqual([
      [
        'seat_characters',
        'campaign_seats!inner(campaigns!inner(title, profile_id))',
        'character_id',
        'k1',
        'campaign_seats.campaign_id',
        'c1',
      ],
      ['characters', 'id, profile_id, schema_version, data, updated_at', 'id', 'k1'],
    ]);
  });

  test.each([
    ['has no seat there', { seat: { data: null } }],
    ['is gone', { sheet: { data: null } }],
    ['has a sheet that cannot be read', { sheet: { data: { ...SHEET, data: {} } } }],
  ])('is nobody when the character %s', async (_, replies) => {
    expect(await store(replies).gifts.recipient('c1', 'k1')).toBeNull();
  });

  test.each([{ seat: { error: {} } }, { sheet: { error: {} } }])(
    'fails out loud when it cannot be read: %j',
    async (replies) => {
      await expect(store(replies).gifts.recipient('c1', 'k1')).rejects.toThrow(
        'gift recipient lookup failed',
      );
    },
  );
});

describe('giving', () => {
  const item = homebrew();

  test('leaves the item with the text that is accepted, under its own id', async () => {
    const { gifts, asked } = store();
    expect(await gifts.give('c1', 'k1', item)).toBe('given');
    expect(asked).toStrictEqual([
      [
        'homebrew_give',
        {
          p_campaign: 'c1',
          p_character: 'k1',
          p_grant: item.id,
          p_item: item,
          p_content: homebrewContent(item),
        },
      ],
    ]);
  });

  test('says when there are too many to take, and fails out loud for anything else', async () => {
    expect(await store({ give: { error: { code: '54000' } } }).gifts.give('c1', 'k1', item)).toBe(
      'too_many_gifts',
    );
    await expect(
      store({ give: { error: { code: '22023' } } }).gifts.give('c1', 'k1', item),
    ).rejects.toThrow('homebrew gift failed');
  });
});
