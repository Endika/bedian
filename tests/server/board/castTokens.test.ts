import { describe, expect, test } from 'vitest';
import { readyTokens } from '../../../src/server/board/castTokens';
import type { CastCharacter, CastRoster } from '../../../src/server/board/ports';
import { board, boardToken } from './boardFixtures';

const ALDARA = 'a1000000-0000-4000-8000-000000000001';
const ORIGINAL = 'a2000000-0000-4000-8000-000000000001';
const COPY = 'a2000000-0000-4000-8000-000000000002';

const sheet: CastCharacter = {
  characterId: ALDARA,
  name: 'Aldara',
  ownerId: 'u1',
  traits: { category: 'medium', speedFeet: 30, darkvisionFeet: 60 },
  portraitAssetId: 'asset-1',
  defaultPortrait: 'humano-f-combatiente',
};

function spyRoster() {
  const asked: (readonly string[])[] = [];
  const roster: CastRoster = {
    castOf: async (_campaignId, ids) => {
      asked.push(ids);
      return [sheet].filter(({ characterId }) => ids.includes(characterId));
    },
  };
  return { roster, asked };
}

const scenery = {
  label: 'Estatua',
  side: 'ambient' as const,
  category: 'medium' as const,
  ambientScript: null,
  monsterId: null,
  x: 2,
  y: 2,
  speedFeet: 0,
  hidden: false,
  noticeDc: null,
  ownerId: null,
  hpCurrent: null,
  hpMax: null,
};

describe('the tokens a game master asks for', () => {
  test('made-up tokens alone never ask the roster for anyone', async () => {
    const { roster, asked } = spyRoster();
    const reply = await readyTokens(board(), roster, [scenery], []);
    expect(reply).toStrictEqual({
      ok: true,
      tokens: [
        {
          ...scenery,
          characterId: null,
          darkvisionFeet: 0,
          portraitAssetId: null,
          defaultPortrait: null,
        },
      ],
    });
    expect(asked).toStrictEqual([]);
  });

  test('a token made from a character wears the portrait of its sheet', async () => {
    const { roster } = spyRoster();
    const reply = await readyTokens(board(), roster, [{ characterId: ALDARA, x: 3, y: 3 }], []);
    expect(reply.ok && reply.tokens[0]).toMatchObject({
      portraitAssetId: 'asset-1',
      defaultPortrait: 'humano-f-combatiente',
    });
  });

  test('the roster is asked once, for the characters alone', async () => {
    const { roster, asked } = spyRoster();
    const reply = await readyTokens(
      board(),
      roster,
      [scenery, { characterId: ALDARA, x: 3, y: 3 }],
      [],
    );
    expect(reply.ok && reply.tokens.map((token) => token.characterId)).toStrictEqual([
      null,
      ALDARA,
    ]);
    expect(asked).toStrictEqual([[ALDARA]]);
  });

  test('the copy of a character on the board does not keep it from being placed', async () => {
    const { roster } = spyRoster();
    const lonely = board({
      tokens: [boardToken({ id: COPY, characterId: ALDARA, copyOf: ORIGINAL, x: 5, y: 5 })],
    });
    const reply = await readyTokens(lonely, roster, [{ characterId: ALDARA, x: 3, y: 3 }], []);
    expect(reply).toMatchObject({ ok: true });
  });

  test('the character itself on the board does, unless a cut is taking its token away', async () => {
    const { roster } = spyRoster();
    const standing = board({
      tokens: [boardToken({ id: ORIGINAL, characterId: ALDARA, x: 5, y: 5 })],
    });
    const wanted = [{ characterId: ALDARA, x: 3, y: 3 }];
    expect(await readyTokens(standing, roster, wanted, [])).toStrictEqual({
      ok: false,
      error: 'character_on_board',
    });
    expect(await readyTokens(standing, roster, wanted, [ORIGINAL])).toMatchObject({ ok: true });
  });
});
