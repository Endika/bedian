import { describe, expect, test } from 'vitest';
import {
  COMPANION_INSTRUCTIONS,
  renderCompanionPersonality,
} from '../../../src/application/ai/companionInstructions';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { toColumns } from '../../../src/application/character/characterDto';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap } from '../../../src/domain/board/GridMap';
import type { RuleProfiles } from '../../../src/infrastructure/supabase/ruleProfiles';
import type { ServerSceneApi } from '../../../src/infrastructure/supabase/sceneTables';
import { createServerCompanionSceneSource } from '../../../src/infrastructure/supabase/serverSceneSource';
import { type TokenRow, toTokenRow } from '../../../src/infrastructure/supabase/tokenRow';
import { createFoundReader, type FoundReader } from '../../../src/server/board/aiFound';
import { createPlaceHandler } from '../../../src/server/board/placeHandler';
import { combatBrief, full } from '../../application/ai/contextFixtures';
import { openMap, withTerrain } from '../../domain/board/moveFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeCombatReader } from '../../fakes/fakeCombatReader';
import { createFakeFoundReader } from '../../fakes/fakeFoundReader';
import { createFakeRests } from '../../fakes/fakeRests';
import { projectColumns } from '../../fakes/projectColumns';
import { board, boardToken, table, visionFor } from '../../server/board/boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const GM = 'd0000000-0000-4000-8000-000000000001';
const BRUNILDA = 'a1000000-0000-4000-8000-000000000001';
const ALDARA = 'a1000000-0000-4000-8000-000000000002';

const PERSONALITY = {
  traits: 'Refunfuña por todo.',
  ideals: 'Cuidar de quien sangra.',
  bonds: 'Su templo de la montaña.',
  flaws: 'No sube a los barcos. Miedos: el mar.',
  relationships: 'Protege al grupo aunque se queje.',
};

const brunilda = makeCharacter({ id: BRUNILDA, name: 'Brunilda', personality: PERSONALITY });
const aldara = makeCharacter({ id: ALDARA, name: 'Aldara' });

const characterRow = (character: typeof brunilda) => {
  const { schemaVersion, data } = toColumns(character);
  return {
    id: character.id,
    profile_id: 'srd-5.2',
    schema_version: schemaVersion,
    data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

const tokenRow = (id: string, characterId: string, label: string): TokenRow => ({
  id,
  side: 'party',
  owner_id: GM,
  character_id: characterId,
  x: 1,
  y: 2,
  size: 1,
  category: 'medium',
  label,
  ambient_script: null,
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
});

type Reply = { data: unknown; error: { code?: string } | null };
const ok = (data: unknown): Reply => ({ data, error: null });

function worldWith(over: Record<string, Reply> = {}): Record<string, Reply> {
  return {
    seat_characters: ok([{ character_id: BRUNILDA }]),
    boards: ok({
      id: BOARD,
      name: 'La cripta de Arnel',
      map_snapshot: JSON.parse(JSON.stringify(packMap(openMap(8, 5)))),
      schema_version: 3,
      campaigns: {
        profile_id: 'srd-5.2',
        play_mode: 'normal',
        gm_mode: 'ia',
        lines: ['arañas'],
        veils: [],
        romance: false,
        distance_unit: 'm',
        reply_length: 'breve',
        bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
        game_sessions: [],
      },
    }),
    campaign_dossiers: ok({ data: { title: 'Secreto del máster' } }),
    fog: ok(null),
    tokens: ok([tokenRow('t-b', BRUNILDA, 'Brunilda'), tokenRow('t-a', ALDARA, 'Aldara')]),
    rolls: ok([]),
    campaign_members: ok([{ user_id: GM }]),
    characters: ok([characterRow(brunilda), characterRow(aldara)]),
    ...over,
  };
}

function setup(
  world: Record<string, Reply> = worldWith(),
  hasRules = true,
  combat = createFakeCombatReader(),
  found: FoundReader = createFakeFoundReader(),
  rests = createFakeRests(),
) {
  const queries: { table: string; steps: unknown[][] }[] = [];
  const api = {
    from(table: string) {
      const query = { table, steps: [] as unknown[][] };
      queries.push(query);
      const reply = world[table];
      const chain: Record<string, unknown> = new Proxy(
        {},
        {
          get: (_, method: string) => {
            if (method === 'then')
              return (resolve: (v: Reply) => unknown) =>
                resolve(
                  table === 'game_sessions'
                    ? projectColumns(reply as Reply, query.steps)
                    : (reply as Reply),
                );
            if (method === 'maybeSingle') {
              return () => {
                query.steps.push([method]);
                return Promise.resolve(reply);
              };
            }
            return (...args: unknown[]) => {
              query.steps.push([method, ...args]);
              return chain;
            };
          },
        },
      );
      return chain;
    },
  } as unknown as ServerSceneApi;
  const profiles: RuleProfiles = { load: async () => (hasRules ? full : null) };
  const source = createServerCompanionSceneSource({ api, profiles, combat, found, rests });
  const load = (
    companionId = BRUNILDA,
    input: string | null = null,
    turns?: { author: string; text: string }[],
  ) =>
    source.load({
      userId: GM,
      campaignId: CAMPAIGN,
      boardId: BOARD,
      companionId,
      input,
      ...(turns ? { turns } : {}),
    });
  return { load, queries, combat, found, rests };
}

describe('the turns given by the caller to a companion', () => {
  const textOf = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>, head: string) =>
    scene?.blocks.find((b) => b.content.startsWith(head))?.content;

  test('are the recent turns, instead of the ones the input makes', async () => {
    const scene = await setup().load(BRUNILDA, 'Vamos.', [
      { author: 'Aldara', text: 'Entro.' },
      { author: 'Bran', text: 'Te sigo.' },
    ]);
    expect(textOf(scene, '# Recent turns')).toBe(
      '# Recent turns, oldest first\n[Aldara] Entro.\n[Bran] Te sigo.',
    );
  });

  test('may be none, and then the input is not shown either', async () => {
    const scene = await setup().load(BRUNILDA, 'Vamos.', []);
    expect(textOf(scene, '# Recent turns')).toBeUndefined();
  });
});

describe('the scene of a companion', () => {
  test('asks for the AI seats of the campaign', async () => {
    const { load, queries } = setup();
    await load();
    expect(queries).toContainEqual({
      table: 'seat_characters',
      steps: [
        ['select', 'seat_id, character_id, campaign_seats!inner(campaign_id, controller)'],
        ['eq', 'campaign_seats.campaign_id', CAMPAIGN],
        ['eq', 'campaign_seats.controller', 'ai'],
      ],
    });
  });

  test('is the one the companion reads, with its own token and character', async () => {
    const scene = await setup().load();
    expect(scene).toMatchObject({ tokenId: 't-b', characterId: BRUNILDA });
  });

  test('is told what its own token found and nobody else’s: it only asks for that', async () => {
    const found = createFakeFoundReader([
      {
        zoneId: 'puerta',
        kind: 'secret',
        cells: [10],
        clue: { text: 'Un rastro de polvo', sense: 'sight' },
        by: ['t-b'],
      },
    ]);
    const { load } = setup(worldWith(), true, createFakeCombatReader(), found);
    const scene = await load();
    expect(found.asked).toStrictEqual([{ boardId: BOARD, tokenIds: ['t-b'] }]);
    expect(scene?.blocks.map((b) => b.content).join('\n')).toContain(
      '- puerta secret at 2,1, 1 cell, found by "Brunilda": "Un rastro de polvo" (sight)',
    );
  });

  test('is not told what another character found, whoever they are, even from the same board', async () => {
    const map: GridMap = {
      ...openMap(8, 8),
      zones: [
        {
          id: 'puerta',
          kind: 'secret',
          name: 'Puerta del fondo',
          dc: 12,
          skillId: null,
          cells: [20],
          clue: { text: 'Un aire frío', sense: 'sight', feet: 10 },
        },
      ],
    };
    const boards = createFakeBoardStore(
      board(
        {
          tokens: [
            boardToken({ id: 't-b', ownerId: GM, label: 'Brunilda' }),
            boardToken({ id: 't-a', ownerId: GM, label: 'Aldara' }),
          ],
        },
        map,
      ),
    );
    boards.marks.push({ zoneId: 'puerta', tokenId: 't-a', score: 15, dc: 12, found: true });
    const { load } = setup(
      worldWith(),
      true,
      createFakeCombatReader(),
      createFoundReader({ store: boards }),
    );
    const text = (await load())?.blocks.map((b) => b.content).join('\n') as string;
    for (const leak of ['Found by the party', 'puerta', 'Un aire frío', 'Puerta del fondo']) {
      expect(text).not.toContain(leak);
    }
    boards.marks.push({ zoneId: 'puerta', tokenId: 't-b', score: 14, dc: 12, found: true });
    const own = (await load())?.blocks.map((b) => b.content).join('\n') as string;
    expect(own).toContain(
      '- puerta secret at 4,2, 1 cell, found by "Brunilda": "Un aire frío" (sight)',
    );
    expect(own).not.toContain('found by "Aldara"');
    expect(own).not.toContain('Puerta del fondo');
  });

  test('is not told of finds when there are none', async () => {
    const scene = await setup().load();
    expect(scene?.blocks.map((b) => b.content).join('\n')).not.toContain('Found by the party');
  });

  test('is not told what only the game master knows: a copy reads as any other token', async () => {
    const copy = {
      ...tokenRow('t-copy', ALDARA, 'Aldara'),
      token_secrets: { copy_of: 't-a', real_label: null, real_side: null },
    };
    const world = worldWith({
      tokens: ok([tokenRow('t-b', BRUNILDA, 'Brunilda'), tokenRow('t-a', ALDARA, 'Aldara'), copy]),
    });
    const scene = await setup(world).load();
    const text = scene?.blocks.map((b) => b.content).join('\n') as string;
    expect(text).toContain('t-copy');
    expect(text).not.toContain('illusory');
    expect(text).not.toContain('Secrets of the game master');
  });

  test('is not told of a hidden foe, which only the game master knows', async () => {
    const lurker = {
      ...tokenRow('t-lurker', ALDARA, 'Gul 1'),
      side: 'foe',
      character_id: null,
      visible_to_party: true,
      hidden: true,
      monster_id: 'skeleton',
    } as TokenRow;
    const world = worldWith({
      tokens: ok([
        tokenRow('t-b', BRUNILDA, 'Brunilda'),
        tokenRow('t-a', ALDARA, 'Aldara'),
        lurker,
      ]),
    });
    const scene = await setup(world).load();
    expect(scene?.names).toStrictEqual({ 't-b': 'Brunilda', 't-a': 'Aldara' });
    const text = scene?.blocks.map((b) => b.content).join('\n') as string;
    expect(text).not.toContain('Gul 1');
    expect(text).not.toContain('t-lurker');
  });

  test('is told of the townsfolk in sight and of none out of it', async () => {
    const townsperson = (id: string, label: string, over: Partial<TokenRow> = {}) =>
      ({
        ...tokenRow(id, ALDARA, label),
        side: 'ambient',
        character_id: null,
        ambient_script: 'guardia',
        ...over,
      }) as TokenRow;
    const world = worldWith({
      tokens: ok([
        tokenRow('t-b', BRUNILDA, 'Brunilda'),
        tokenRow('t-a', ALDARA, 'Aldara'),
        townsperson('t-near', 'Guardia cercana'),
        townsperson('t-far', 'Guardia lejana', { visible_to_party: false }),
      ]),
    });
    const text = (await setup(world).load())?.blocks.map((b) => b.content).join('\n') as string;
    expect(text).toContain('t-near "Guardia cercana"');
    expect(text).not.toContain('Guardia lejana');
    expect(text).not.toContain('t-far');
  });

  test('puts the stored personality, quoted, in the prompt of the turn, with the instructions of a companion', async () => {
    const scene = await setup().load();
    const text = scene?.blocks.map((b) => b.content).join('\n') as string;
    expect(scene?.blocks[0]?.content).toBe(COMPANION_INSTRUCTIONS);
    expect(text).toContain(renderCompanionPersonality(PERSONALITY));
    expect(text).toContain('Refunfuña por todo.');
  });

  test('has the others as the party and no dossier, which is for the game master alone', async () => {
    const scene = await setup().load();
    expect(scene?.blocks.map((b) => b.content.split('\n')[0])).toStrictEqual([
      COMPANION_INSTRUCTIONS.split('\n')[0],
      '# Table settings',
      expect.stringMatching(/^# Rules in play/),
      '# Your character',
      '# Party',
      '# Current scene, as the party sees it',
    ]);
    const text = scene?.blocks.map((b) => b.content).join('\n') as string;
    expect(text).not.toContain('Secreto del máster');
    expect(text).toContain('Aldara');
    expect(scene?.blocks[4]?.content).not.toContain('Brunilda');
  });
});

describe('the days and the exhaustion a companion reads', () => {
  test('are the day of the table, who is in the open short rest, and the exhaustion of itself and of the others', async () => {
    const world = worldWith({
      tokens: ok([
        { ...tokenRow('t-b', BRUNILDA, 'Brunilda'), exhaustion: 2 },
        { ...tokenRow('t-a', ALDARA, 'Aldara'), exhaustion: 1 },
      ]),
    });
    const rests = createFakeRests(9, [BRUNILDA]);
    const scene = await setup(
      world,
      true,
      createFakeCombatReader(),
      createFakeFoundReader(),
      rests,
    ).load();
    const text = scene?.blocks.map((block) => block.content).join('\n');
    expect(text).toContain('Location: La cripta de Arnel\nDay of the game: 9\n');
    expect(text).toContain('A short rest is open: "Brunilda" may spend hit dice, one at a time.');
    expect(text).toMatch(/Brunilda[^\n]*\n[^\n]*passive Perception \d+, exhaustion 2\n/);
    expect(text).toMatch(/Aldara[^\n]*\n[^\n]*passive Perception \d+, exhaustion 1\n/);
  });
});

describe('what the companion hears', () => {
  const PIPO = 'a1000000-0000-4000-8000-000000000003';
  const pipo = makeCharacter({ id: PIPO, name: 'Pipo' });
  const crowded = () =>
    worldWith({
      seat_characters: ok([{ character_id: BRUNILDA }, { character_id: PIPO }]),
      tokens: ok([
        tokenRow('t-b', BRUNILDA, 'Brunilda'),
        tokenRow('t-a', ALDARA, 'Aldara'),
        tokenRow('t-p', PIPO, 'Pipo'),
      ]),
      characters: ok([characterRow(brunilda), characterRow(aldara), characterRow(pipo)]),
    });
  const textOf = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>, head: string) =>
    scene?.blocks.find((b) => b.content.startsWith(head))?.content;

  test('is what was said, as the game master hears it, by the one character of the person that is not a companion', async () => {
    const scene = await setup(crowded()).load(BRUNILDA, 'Vamos a la cripta.');
    expect(textOf(scene, '# Recent turns')).toBe(
      '# Recent turns, oldest first\n[Aldara] Vamos a la cripta.',
    );
  });

  test('is a neutral label when the person has no single character of their own', async () => {
    const world = crowded();
    world.tokens = ok([tokenRow('t-b', BRUNILDA, 'Brunilda'), tokenRow('t-p', PIPO, 'Pipo')]);
    const scene = await setup(world).load(BRUNILDA, 'Hola.');
    expect(textOf(scene, '# Recent turns')).toBe('# Recent turns, oldest first\n[Jugador] Hola.');
  });

  test('is nothing when the turn just goes on', async () => {
    expect(textOf(await setup(crowded()).load(), '# Recent turns')).toBeUndefined();
  });

  test('marks the other companions of the party, and nobody else', async () => {
    const party = textOf(await setup(crowded()).load(), '# Party') as string;
    expect(party).toContain(`## "Pipo" (id ${PIPO}, token t-p, AI companion)`);
    expect(party).toContain(`## "Aldara" (id ${ALDARA}, token t-a)`);
    expect(party).not.toContain('Brunilda');
  });
});

describe('the token that placing the character of an AI seat makes', () => {
  test('is the party token the companion needs: it reads its scene with it', async () => {
    const store = table();
    store.board.tokens = [];
    store.setRole(GM, 'gm');
    store.cast = [
      {
        characterId: BRUNILDA,
        name: 'Brunilda',
        ownerId: GM,
        traits: { category: 'medium', speedFeet: 30, darkvisionFeet: 0 },
        portraitAssetId: null,
        defaultPortrait: null,
      },
    ];
    const place = createPlaceHandler({
      ambientScripts: new Set(),
      store,
      roles: store,
      roster: store,
      bestiary: store,
      visionFor,
      newId: () => 'a9000000-0000-4000-8000-000000000001',
    });
    const placed = await place(GM, {
      boardId: store.board.id,
      version: store.board.version,
      token: { characterId: BRUNILDA, x: 1, y: 1 },
    });
    expect(placed).toMatchObject({ ok: true });
    const stored: Record<string, unknown> = { ...toTokenRow(store.board.tokens[0] as BoardToken) };
    delete stored.copy_of;
    const scene = await setup(worldWith({ tokens: ok([stored]) })).load();
    expect(scene).toMatchObject({
      tokenId: 'a9000000-0000-4000-8000-000000000001',
      characterId: BRUNILDA,
    });
  });
});

describe('a companion that is not there', () => {
  test('is null when the character sits in no AI seat', async () => {
    expect(await setup().load(ALDARA)).toBeNull();
  });

  test('is null when the seats are none', async () => {
    const { load } = setup(worldWith({ seat_characters: ok([]) }));
    expect(await load()).toBeNull();
  });

  test('is null when its token is not on the board', async () => {
    const { load } = setup(worldWith({ tokens: ok([tokenRow('t-a', ALDARA, 'Aldara')]) }));
    expect(await load()).toBeNull();
  });

  test('is null when the board or its rules are missing', async () => {
    expect(await setup(worldWith({ boards: ok(null) })).load()).toBeNull();
    expect(await setup(worldWith(), false).load()).toBeNull();
  });

  test('fails when the seats cannot be read', async () => {
    const { load } = setup(worldWith({ seat_characters: { data: null, error: { code: 'x' } } }));
    await expect(load()).rejects.toThrow('scene lookup failed');
  });
});

describe('the combat in the scene of a companion', () => {
  test('is read from the server as the party, whatever the step is, after the scene', async () => {
    const combat = createFakeCombatReader(combatBrief());
    const scene = await setup(worldWith(), true, combat).load();
    expect(combat.asked).toStrictEqual([[CAMPAIGN, 'party']]);
    const heads = scene?.blocks.map((b) => b.content.split('\n')[0]);
    expect(heads?.indexOf('# Combat')).toBe(
      (heads?.indexOf('# Current scene, as the party sees it') ?? 0) + 1,
    );
  });

  test('is not there when there is no combat', async () => {
    const scene = await setup().load();
    expect(scene?.blocks.some((b) => b.content.startsWith('# Combat'))).toBe(false);
  });

  test('is not asked for a companion that is not there', async () => {
    const combat = createFakeCombatReader(combatBrief());
    expect(await setup(worldWith(), true, combat).load('nobody')).toBeNull();
    expect(combat.asked).toStrictEqual([]);
  });
});

describe('the ground a companion is told of', () => {
  const rock = (
    fog: boolean,
    width = 8,
    cells: readonly [number, number][] = [
      [3, 2],
      [6, 4],
    ],
  ) =>
    cells.reduce((map, [x, y]) => withTerrain(map, { x, y }, 'impassable'), {
      ...openMap(width, 5),
      fog,
    });
  const withMap = (map: ReturnType<typeof openMap>, over: Record<string, Reply> = {}) => {
    const base = worldWith();
    const board = base.boards?.data as { map_snapshot: unknown };
    return worldWith({
      boards: ok({ ...board, map_snapshot: JSON.parse(JSON.stringify(packMap(map))) }),
      ...over,
    });
  };
  const explored = (columns: number, rows = 5) => {
    const memory = emptyFog(8, 5);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < columns; x++) {
        const index = y * 8 + x;
        memory.bits[index >> 3] = (memory.bits[index >> 3] as number) | (1 << (index & 7));
      }
    }
    return ok({ explored: encodeFog(memory) });
  };
  const groundOf = async (world: Record<string, Reply>) => {
    const text = ((await setup(world).load())?.blocks ?? []).map((b) => b.content).join('\n');
    const at = text.indexOf('Ground near');
    return at === -1 ? null : text.slice(at).split('\n').slice(1, 6);
  };

  test('is only what the party has explored, and the shape of a room it has not is not told', async () => {
    const lines = await groundOf(withMap(rock(true), { fog: explored(5) }));
    expect(lines).toStrictEqual(['0: 0-4', '1: 0-4', '2: 0-2,4', '3: 0-4', '4: 0-4']);
  });

  test('stops at the last row the party has explored, as it does at the last column', async () => {
    const lines = await groundOf(withMap(rock(true), { fog: explored(5, 3) }));
    expect(lines).toStrictEqual(['0: 0-4', '1: 0-4', '2: 0-2,4']);
  });

  test('is told of a rock in a room the party has not explored by nothing at all', async () => {
    const lines = await groundOf(withMap(rock(true, 8, [[6, 4]]), { fog: explored(5) }));
    expect(lines).toBeNull();
  });

  test('is nothing when the party has explored nothing, or its memory is missing', async () => {
    expect(await groundOf(withMap(rock(true), { fog: ok(null) }))).toBeNull();
    expect(
      await groundOf(withMap(rock(true), { fog: ok({ explored: 'no es base64' }) })),
    ).toBeNull();
  });

  test('reads the memory of the party once, though the props ask for it too', async () => {
    const props = [{ id: 'p', propId: 'table', x: 1, y: 1, rotation: 0 as const }];
    const { load, queries } = setup(withMap({ ...rock(true), props }, { fog: explored(5) }));
    await load();
    expect(queries.filter(({ table }) => table === 'fog')).toHaveLength(1);
  });

  test('is all of it on a map with no fog, and then it asks for no memory', async () => {
    const world = withMap(rock(false));
    const { load, queries } = setup(world);
    const text = ((await load())?.blocks ?? []).map((b) => b.content).join('\n');
    expect(text).toContain('2: 0-2,4-7');
    expect(text).toContain('4: 0-5,7');
    expect(queries.some(({ table }) => table === 'fog')).toBe(false);
  });

  test('is not drawn around a creature the party does not see', async () => {
    const lurker = {
      ...tokenRow('t-lurker', ALDARA, 'Gul 1'),
      side: 'foe',
      character_id: null,
      x: 20,
      y: 0,
      hidden: true,
      monster_id: 'skeleton',
    } as TokenRow;
    const map = {
      ...rock(false, 30, [[21, 0]]),
    };
    const tokens = [tokenRow('t-b', BRUNILDA, 'Brunilda'), tokenRow('t-a', ALDARA, 'Aldara')];
    const hidden = await groundOf(withMap(map, { tokens: ok([...tokens, lurker]) }));
    expect(hidden).toBeNull();
    const seen = await groundOf(
      withMap(map, { tokens: ok([...tokens, { ...lurker, hidden: false }]) }),
    );
    expect(seen?.[0]).toBe('0: 0-7,14-20,22-26');
  });
});

describe('the sessions before, for a companion', () => {
  const SECRET = 'EL-CULTISTA-ES-EL-POSADERO';
  const rows = [
    { number: 2, summary: 'Cruzaron el puente.', summary_gm: `${SECRET} 2` },
    { number: 1, summary: null, summary_gm: `${SECRET} 1` },
    { number: 0, summary: 'Llegaron al pueblo.', summary_gm: SECRET },
  ];
  const withSessions = (data: unknown[]) => {
    const base = worldWith();
    const board = base.boards?.data as { campaigns: Record<string, unknown> };
    return worldWith({
      boards: ok({ ...board, campaigns: { ...board.campaigns, game_sessions: [{ number: 1 }] } }),
      game_sessions: ok(data),
    });
  };
  const textOf = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
    (scene?.blocks ?? []).map((b) => b.content).join('\n');

  test('asks for nothing more when the table has no session', async () => {
    const { load, queries } = setup();
    expect(textOf(await load())).not.toContain('# Earlier sessions');
    expect(queries.some(({ table }) => table === 'game_sessions')).toBe(false);
  });

  test('is told only what the group was told, and asks for no other column', async () => {
    const { load, queries } = setup(withSessions(rows));
    const scene = await load();
    expect(queries.filter(({ table }) => table === 'game_sessions')).toStrictEqual([
      {
        table: 'game_sessions',
        steps: [
          ['select', 'number, summary'],
          ['eq', 'campaign_id', CAMPAIGN],
          ['eq', 'summary_state', 'ready'],
          ['order', 'number', { ascending: false }],
          ['limit', 10],
        ],
      },
    ]);
    const text = textOf(scene);
    expect(text).toContain('Session 0: "Llegaron al pueblo."\nSession 2: "Cruzaron el puente."');
    expect(text).not.toContain('Session 1:');
    expect(text).not.toContain(SECRET);
    expect(text).not.toContain('EL-CULTISTA');
  });

  test('has them in the cached prefix, before its own sheet', async () => {
    const scene = await setup(withSessions(rows)).load();
    const heads = scene?.blocks.map((b) => [b.cacheable, b.content.split('\n')[0]]);
    expect(heads?.slice(3, 5)).toStrictEqual([
      [true, '# Earlier sessions'],
      [false, '# Your character'],
    ]);
  });
});
