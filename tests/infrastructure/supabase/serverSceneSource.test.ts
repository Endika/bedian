import { describe, expect, test } from 'vitest';
import { WALKS_ARE_MOVES } from '../../../src/application/ai/buildContext';
import { validateNarration } from '../../../src/application/ai/narration';
import { renderDossier } from '../../../src/application/ai/renderDossier';
import { estimateTokens } from '../../../src/application/ai/tokenEstimate';
import { setFloor } from '../../../src/application/board/editor/floor';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { MAP_SCHEMA_VERSION, packMap } from '../../../src/application/board/mapCodec';
import { toColumns } from '../../../src/application/character/characterDto';
import { ROLL_COLUMNS } from '../../../src/application/dice/RollMessage';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import type { AmbientScript } from '../../../src/domain/ambient/AmbientScript';
import { emptyFog } from '../../../src/domain/board/fog/FogMemory';
import type { GridMap, PlacedProp, Zone } from '../../../src/domain/board/GridMap';
import type { HomebrewItem } from '../../../src/domain/character/Homebrew';
import { homebrewContent } from '../../../src/domain/mechanics/homebrewAtTable';
import { srdCombat } from '../../../src/domain/mechanics/srd/srdCombat';
import { srdPerception } from '../../../src/domain/mechanics/srd/srdPerception';
import type { RuleProfiles } from '../../../src/infrastructure/supabase/ruleProfiles';
import {
  RECENT_ROLLS,
  type SceneBoardRow,
  type ServerSceneApi,
} from '../../../src/infrastructure/supabase/sceneTables';
import {
  createServerSceneSource,
  SCENE_BUDGET,
  UNNAMED_AUTHOR,
} from '../../../src/infrastructure/supabase/serverSceneSource';
import type { StoredTokenRow } from '../../../src/infrastructure/supabase/tokenRow';
import { createFoundReader, type FoundReader } from '../../../src/server/board/aiFound';
import type { RoomsReader } from '../../../src/server/board/aiRooms';
import { AI_GM_SEARCH, createSearchCore } from '../../../src/server/board/searchHandler';
import type { CombatRoller } from '../../../src/server/combat/combatRoller';
import { combatBrief, full } from '../../application/ai/contextFixtures';
import { MAREA, TOWN } from '../../domain/ambient/townFixtures';
import { openMap, withEdge, withTerrain } from '../../domain/board/moveFixtures';
import { asJson, makeDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeCombatReader } from '../../fakes/fakeCombatReader';
import { createFakeCombats } from '../../fakes/fakeCombats';
import { createFakeFoundReader } from '../../fakes/fakeFoundReader';
import { createFakeRests } from '../../fakes/fakeRests';
import { createFakeSearchStore } from '../../fakes/fakeSearchStore';
import { projectColumns } from '../../fakes/projectColumns';
import { storedToken } from '../../fakes/storedToken';
import { board, boardToken, visionFor } from '../../server/board/boardFixtures';

const CAMPAIGN = 'c0000000-0000-4000-8000-000000000001';
const BOARD = 'b0000000-0000-4000-8000-000000000001';
const USER = 'd0000000-0000-4000-8000-000000000001';
const OTHER_USER = 'd0000000-0000-4000-8000-000000000002';
const ALDARA = 'a1000000-0000-4000-8000-000000000001';
const BRAN = 'a1000000-0000-4000-8000-000000000002';

const GUARD: AmbientScript = {
  id: 'guardia-de-ronda',
  name: 'Guardia de ronda',
  description: 'Una persona de la guardia que recorre las calles.',
  category: 'ciudad',
  size: 'medium',
  behaviour: { kind: 'patrol' },
  lines: ['Circulen.', 'Todo en orden.', 'Quien anda ahí.'],
  reaction: 'watch',
};
const ambientScripts = [GUARD];

const campaignRow = (
  over: Partial<NonNullable<SceneBoardRow['campaigns']>> = {},
): NonNullable<SceneBoardRow['campaigns']> => ({
  profile_id: 'srd-5.2',
  play_mode: 'normal',
  gm_mode: 'ia',
  lines: [],
  veils: [],
  romance: false,
  distance_unit: 'm',
  reply_length: 'breve',
  bar_colors: ['#c93c3c', '#3f9d57', '#3b78d4'],
  game_sessions: [],
  ...over,
});

const boardRow = (over: Partial<SceneBoardRow> = {}): SceneBoardRow => ({
  id: BOARD,
  name: 'La cripta de Arnel',
  map_snapshot: JSON.parse(JSON.stringify(packMap(openMap(8, 5)))),
  schema_version: 3,
  source_map_id: null,
  campaigns: campaignRow(),
  ...over,
});

const tokenRow = (over: Partial<StoredTokenRow>) =>
  storedToken({ id: 't-aldara', owner_id: USER, character_id: ALDARA, ...over });

const characterRow = (id: string, name: string, homebrewItems?: readonly HomebrewItem[]) => {
  const { schemaVersion, data } = toColumns(
    makeCharacter({ id, name, ...(homebrewItems ? { homebrew: homebrewItems } : {}) }),
  );
  return {
    id,
    profile_id: 'srd-5.2',
    schema_version: schemaVersion,
    data,
    updated_at: '2026-12-13T00:00:00Z',
  };
};

const rollRow = (id: string, over: Record<string, unknown> = {}) => ({
  id,
  campaign_id: CAMPAIGN,
  actor_id: USER,
  actor_token_id: null,
  spec: '1d20+3',
  purpose: `prueba ${id}`,
  outcome: { dice: [], total: 15, success: true, hit: null },
  total: 15,
  success: true,
  anim_seed: 1,
  visibility: 'public',
  commitment: null,
  salt: null,
  source: 'server',
  request_key: 'e0000000-0000-4000-8000-000000000001',
  created_at: '2026-12-13T00:00:00Z',
  ...over,
});

type Reply = { data: unknown; error: { code?: string } | null };
type World = {
  boards: Reply;
  fog: Reply;
  campaign_dossiers: Reply;
  tokens: Reply;
  rolls: Reply;
  campaign_members: Reply;
  seat_characters: Reply;
  characters: Reply;
  game_sessions: Reply;
  homebrew_rulings: Reply;
  character_concentration: Reply;
  lasting_effects: Reply;
  campaigns: Reply;
  place_townsfolk: Reply;
};

const ok = (data: unknown): Reply => ({ data, error: null });

function worldWith(over: Partial<World> = {}): World {
  return {
    boards: ok(boardRow()),
    fog: ok(null),
    campaign_dossiers: ok(null),
    tokens: ok([tokenRow({})]),
    rolls: ok([]),
    campaign_members: ok([{ user_id: USER }, { user_id: OTHER_USER }]),
    seat_characters: ok([]),
    characters: ok([characterRow(ALDARA, 'Aldara')]),
    game_sessions: ok([]),
    homebrew_rulings: ok([]),
    character_concentration: ok([]),
    lasting_effects: ok([]),
    campaigns: ok({ gm_mode: 'humano' }),
    place_townsfolk: ok([]),
    ...over,
  };
}

const queryOf = <T extends { table: string }>(queries: readonly T[], table: string) =>
  queries.find((query) => query.table === table);

/** A client that answers each table as told and writes down every step of every query. */
function fakeClient(world: World) {
  const queries: { table: string; steps: unknown[][] }[] = [];
  const api = {
    from(table: keyof World) {
      const query = { table, steps: [] as unknown[][] };
      queries.push(query);
      const reply = world[table];
      const chain: Record<string, unknown> = new Proxy(
        {},
        {
          get: (_, method: string) => {
            if (method === 'then') {
              return (resolve: (value: Reply) => unknown) =>
                resolve(table === 'game_sessions' ? projectColumns(reply, query.steps) : reply);
            }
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
  };
  return { api: api as unknown as ServerSceneApi, queries };
}

function setup(
  world: World = worldWith(),
  profile: 'srd' | 'none' = 'srd',
  combat = createFakeCombatReader(),
  found: FoundReader = createFakeFoundReader(),
  rests = createFakeRests(),
  rooms: RoomsReader = async () => [],
) {
  const { api, queries } = fakeClient(world);
  const loaded: string[] = [];
  const profiles: RuleProfiles = {
    load: async (id) => {
      loaded.push(id);
      return profile === 'srd' ? full : null;
    },
  };
  const source = createServerSceneSource({
    api,
    profiles,
    ambientScripts,
    combat,
    found,
    rests,
    rooms,
  });
  const load = (
    input: string | null = null,
    userId = USER,
    turns?: { author: string; text: string }[],
  ) =>
    source.load({
      campaignId: CAMPAIGN,
      boardId: BOARD,
      userId,
      input,
      ...(turns ? { turns } : {}),
    });
  return { load, queries, loaded, combat, found, rests };
}

const sceneOf = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
  scene?.blocks.find((b) => b.content.startsWith('# Current scene'))?.content;

const allText = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
  scene?.blocks.map((b) => b.content).join('\n');

describe('the days and the exhaustion of the scene', () => {
  test('tells the day the table is on, and nobody rests while no short rest is open', async () => {
    const { load, rests } = setup(
      worldWith(),
      'srd',
      createFakeCombatReader(),
      createFakeFoundReader(),
      createFakeRests(7),
    );
    const text = sceneOf(await load());
    expect(text).toContain('Location: La cripta de Arnel\nDay of the game: 7\n');
    expect(text).not.toContain('short rest');
    expect(rests.asked).toStrictEqual([
      { method: 'window', campaignId: CAMPAIGN },
      { method: 'day', campaignId: CAMPAIGN },
    ]);
  });
});

test('the spell a character concentrates on is told on its sheet, and asked for the party only', async () => {
  const { load, queries } = setup(
    worldWith({
      characters: ok([characterRow(ALDARA, 'Aldara')]),
      character_concentration: ok([
        { character_id: 'another', spell_id: 'bless', level: 1 },
        { character_id: ALDARA, spell_id: 'web', level: 3 },
      ]),
    }),
  );
  const blocks = (await load())?.blocks ?? [];
  expect(blocks.find((b) => b.content.startsWith('# Party'))?.content).toContain(
    'Concentrating on web, cast at level 3',
  );
  expect(queries.find(({ table }) => table === 'character_concentration')?.steps).toContainEqual([
    'in',
    'character_id',
    [ALDARA],
  ]);
});

test('what a spell goes on doing by itself is told with its caster', async () => {
  const effect = {
    name: 'Telaraña',
    when: 'start',
    save: null,
    damage: null,
    halfOnSuccess: false,
    conditionId: 'restrained',
    reach: { aroundFeet: 10 },
    spares: [],
  };
  const { id, label } = tokenRow({});
  const { load } = setup(worldWith({ lasting_effects: ok([{ token_id: id, effect }]) }));
  const blocks = (await load())?.blocks ?? [];
  expect(blocks.find((b) => b.content.startsWith('# Spells in force now'))?.content).toContain(
    `"Telaraña" of "${label}", as each turn begins`,
  );
});

test('a curse is told with whom it is on', async () => {
  const cursed = 'a0000000-0000-4000-8000-000000000009';
  const { id, label } = tokenRow({});
  const effect = {
    name: 'Maleficio',
    when: 'hit',
    save: null,
    damage: { dice: '1d6', damageTypeId: 'necrotic' },
    halfOnSuccess: false,
    conditionId: null,
    reach: { targetIds: [cursed] },
    spares: [],
  };
  const { load } = setup(worldWith({ lasting_effects: ok([{ token_id: id, effect }]) }));
  const blocks = (await load())?.blocks ?? [];
  expect(blocks.find((b) => b.content.startsWith('# Spells in force now'))?.content).toContain(
    `"Maleficio" of "${label}", with each hit of its caster on "${cursed}"`,
  );
});

describe('the homebrew items of the party', () => {
  const strong = homebrew({ id: 'strong', effects: [{ kind: 'armor-class', bonus: 5 }] });
  const ruling = {
    character_id: ALDARA,
    item_id: 'strong',
    content: homebrewContent(strong),
    verdict: 'accepted',
  };
  const partyOf = async (over: Partial<World> = {}) => {
    const { load, queries } = setup(
      worldWith({
        characters: ok([characterRow(ALDARA, 'Aldara', [homebrew(), strong])]),
        ...over,
      }),
    );
    const blocks = (await load())?.blocks ?? [];
    return { text: blocks.find((b) => b.content.startsWith('# Party'))?.content, queries };
  };

  test('do what they say only when they count at the table, on the sheet too', async () => {
    const { text, queries } = await partyOf();
    expect(text).toContain('): "+1 al ataque y al daño');
    expect(text).toContain('(item strong, made from: Cimitarra, in use): nothing special');
    expect(text).toContain('AC 10,');
    expect(queries.find(({ table }) => table === 'homebrew_rulings')?.steps).toContainEqual([
      'in',
      'character_id',
      [ALDARA],
    ]);
  });

  test('that the game master accepted count', async () => {
    const { text } = await partyOf({ homebrew_rulings: ok([ruling]) });
    expect(text).toContain('"+5 a la clase de armadura"');
    expect(text).toContain('AC 15,');
  });

  test('ask for no decisions when nobody has any', async () => {
    const { queries } = await partyOf({ characters: ok([characterRow(ALDARA, 'Aldara')]) });
    expect(queries.map(({ table }) => table)).not.toContain('homebrew_rulings');
  });
});

describe('the scene of a board', () => {
  test('reads each table by the ids it was asked for, never the secrets of the board', async () => {
    const { load, queries } = setup();
    await load();
    expect(queries).toStrictEqual([
      {
        table: 'boards',
        steps: [
          [
            'select',
            'id, name, map_snapshot, schema_version, source_map_id, campaigns!boards_campaign_id_fkey(profile_id, play_mode, gm_mode, lines, veils, romance, distance_unit, reply_length, bar_colors, game_sessions(number))',
          ],
          ['eq', 'id', BOARD],
          ['eq', 'campaign_id', CAMPAIGN],
          ['maybeSingle'],
        ],
      },
      {
        table: 'campaign_dossiers',
        steps: [['select', 'data'], ['eq', 'campaign_id', CAMPAIGN], ['maybeSingle']],
      },
      {
        table: 'tokens',
        steps: [
          [
            'select',
            '*, token_secrets!token_secrets_token_id_fkey(*), characters!tokens_character_id_fkey(portrait_asset_id, species_id:data->>speciesId, gender:data->>grammaticalGender, class_id:data->classes->0->>classId)',
          ],
          ['eq', 'board_id', BOARD],
        ],
      },
      {
        table: 'rolls',
        steps: [
          ['select', ROLL_COLUMNS],
          ['eq', 'campaign_id', CAMPAIGN],
          ['eq', 'visibility', 'public'],
          ['order', 'created_at', { ascending: false }],
          ['limit', 10],
        ],
      },
      {
        table: 'seat_characters',
        steps: [
          ['select', 'seat_id, character_id, campaign_seats!inner(campaign_id, controller)'],
          ['eq', 'campaign_seats.campaign_id', CAMPAIGN],
          ['eq', 'campaign_seats.controller', 'ai'],
        ],
      },
      {
        table: 'campaign_members',
        steps: [
          ['select', 'user_id'],
          ['eq', 'campaign_id', CAMPAIGN],
        ],
      },
      {
        table: 'characters',
        steps: [
          ['select', 'id, profile_id, schema_version, data, updated_at'],
          ['in', 'id', [ALDARA]],
          ['in', 'owner_id', [USER, OTHER_USER]],
          ['eq', 'profile_id', 'srd-5.2'],
        ],
      },
      {
        table: 'character_concentration',
        steps: [
          ['select', 'character_id, spell_id, level'],
          ['in', 'character_id', [ALDARA]],
        ],
      },
      {
        table: 'lasting_effects',
        steps: [
          ['select', 'token_id, effect'],
          ['in', 'token_id', [tokenRow({}).id]],
        ],
      },
    ]);
    expect(RECENT_ROLLS).toBe(10);
  });

  describe('with background characters', () => {
    const guard = (over: Partial<StoredTokenRow> = {}) =>
      tokenRow({
        id: 't-guard',
        side: 'ambient',
        owner_id: null,
        character_id: null,
        label: 'Guardia del puente',
        ambient_script: 'guardia-de-ronda',
        ...over,
      });
    const ambientBlock = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
      scene?.blocks.find((b) => b.content.startsWith('# Ambient characters'));

    test('tells the game master the script of each one in sight, right after the scene', async () => {
      const { load } = setup(worldWith({ tokens: ok([tokenRow({}), guard()]) }));
      const scene = await load();
      const kinds = scene?.blocks.map((b) => b.content.split('\n')[0]);
      const at = kinds?.indexOf('# Ambient characters') as number;
      expect(kinds?.[at - 1]).toBe('# Current scene, as the party sees it');
      expect(ambientBlock(scene)).toMatchObject({ kind: 'scene', cacheable: false });
      expect(ambientBlock(scene)?.content).toContain(
        '- t-guard "Guardia del puente": "Guardia de ronda"',
      );
      expect(ambientBlock(scene)?.content).toContain('"Circulen."');
    });

    test('tells who somebody of a place is, from what the game master wrote', async () => {
      const { load } = setup(
        worldWith({
          tokens: ok([tokenRow({}), guard({ label: 'Marea', ambient_script: MAREA.id })]),
          place_townsfolk: ok([{ place_id: 'p1', data: TOWN }]),
        }),
      );
      expect(ambientBlock(await load())?.content).toContain(
        '- t-guard "Marea": "Pescadera" (ciudad, medium): "Regatea por deporte."',
      );
    });

    test('leaves out the one that is hidden and the one the library does not know', async () => {
      const { load } = setup(
        worldWith({
          tokens: ok([
            tokenRow({}),
            guard({ hidden: true }),
            guard({ id: 't-other', ambient_script: 'no-existe' }),
          ]),
        }),
      );
      expect(ambientBlock(await load())).toBeUndefined();
    });

    test('lets the game master voice the townsfolk in sight, and none that is out of sight, hidden or scenery', async () => {
      const { load } = setup(
        worldWith({
          tokens: ok([
            tokenRow({}),
            guard({ id: 't-near' }),
            guard({ id: 't-far', label: 'Guardia lejana', visible_to_party: false }),
            guard({ id: 't-hidden', hidden: true }),
            guard({ id: 't-urn', label: 'Urna', ambient_script: null }),
          ]),
        }),
      );
      const scene = await load('Miro.');
      expect(scene?.speakerIds).toStrictEqual(['t-near']);
      const text = allText(scene) as string;
      expect(text).toContain(
        '- t-near "Guardia del puente" (ambient) at 1,2, size 1, 0 metres from "Aldara", may speak',
      );
      expect(text).not.toContain('Guardia lejana');
      expect(text).not.toContain('t-far');
      expect(ambientBlock(scene)?.content).not.toContain('t-far');
    });
  });

  test('tells the game master the board, the party and what the person said', async () => {
    const { load } = setup();
    const scene = await load('Abro la puerta.');
    expect(scene?.blocks.map((b) => [b.kind, b.cacheable, b.content.split('\n')[0]])).toStrictEqual(
      [
        ['rules', true, expect.stringMatching(/^You are the game master/)],
        ['rules', true, '# Table settings'],
        ['rules', true, '# Rules in play: D&D · SRD 5.2'],
        ['scene', false, '# Party'],
        ['scene', false, '# Current scene, as the party sees it'],
        ['turns', false, '# Recent turns, oldest first'],
      ],
    );
    expect(sceneOf(scene)).toBe(
      [
        '# Current scene, as the party sees it',
        'Location: La cripta de Arnel',
        'Day of the game: 4',
        'Map: 8 by 5 cells, 1.5 metres each.',
        'Each token that is not of the party says how far it is from the nearest of them. Between any other two there are as many cells as the larger of the gaps between their columns and between their rows: count them before you say how far anyone is.',
        'Tokens in sight (id, label, side, column and row of the top left cell). One that is dying, down, stable or dead says so; any other is on its feet, even if it was told fallen. One hurt since it came to the board says so too, and one that the story tells wounded still is, even if its line says nothing:',
        '- t-aldara "Aldara" (party) at 1,2, size 1',
        WALKS_ARE_MOVES,
      ].join('\n'),
    );
    expect(scene?.blocks.at(-1)?.content).toBe(
      '# Recent turns, oldest first\n[Aldara] Abro la puerta.',
    );
    expect(allText(scene)).toContain(`## "Aldara" (id ${ALDARA}, token t-aldara): `);
    expect(scene?.speakerIds).toStrictEqual([]);
  });

  describe('what the party found', () => {
    const door = {
      zoneId: 'puerta',
      kind: 'secret' as const,
      cells: [10],
      clue: { text: 'Un rastro de polvo', sense: 'sight' as const },
      by: [] as string[],
    };

    test('is asked for the tokens that look for the party, and told with the names they have at the table', async () => {
      const found = createFakeFoundReader([{ ...door, by: ['t-aldara'] }]);
      const world = worldWith({
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran' }),
          tokenRow({
            id: 't-orco',
            side: 'foe',
            owner_id: null,
            character_id: null,
            label: 'Orco',
          }),
        ]),
      });
      const { load } = setup(world, 'srd', createFakeCombatReader(), found);
      const scene = sceneOf(await load());
      expect(found.asked).toStrictEqual([{ boardId: BOARD, tokenIds: ['t-aldara', 't-bran'] }]);
      expect(scene).toContain(
        '- puerta secret at 2,1, 1 cell, found by "Aldara": "Un rastro de polvo" (sight)',
      );
    });

    test('is left out when nothing was found, or the board is not there to ask', async () => {
      expect(sceneOf(await setup().load())).not.toContain('Found by the party');
      const missing = createFakeFoundReader(null);
      const { load } = setup(worldWith(), 'srd', createFakeCombatReader(), missing);
      expect(sceneOf(await load())).not.toContain('Found by the party');
    });
  });

  test('keeps the turns inside the budget it sets', async () => {
    const { load } = setup();
    const input = 'a'.repeat(500);
    const scene = await load(input);
    expect(scene?.blocks.at(-1)?.content).toBe(`# Recent turns, oldest first\n[Aldara] ${input}`);
    expect(SCENE_BUDGET.total).toBeGreaterThan(SCENE_BUDGET.turns);
  });
});

describe('who sees what', () => {
  const foe = (over: Partial<StoredTokenRow>) =>
    tokenRow({ side: 'foe', owner_id: null, character_id: null, ...over });

  test('never lets a player character or a companion speak, even in sight', async () => {
    const { load } = setup(
      worldWith({ tokens: ok([tokenRow({ visible_to_party: true }), foe({ id: 't-1' })]) }),
    );
    expect((await load())?.speakerIds).toStrictEqual(['t-1']);
  });

  test('lets no creature that understands but cannot speak speak either', async () => {
    const { load } = setup(
      worldWith({
        tokens: ok([
          foe({ id: 't-bones', label: 'Huesos', visible_to_party: true, monster_id: 'skeleton' }),
          foe({ id: 't-goblin', visible_to_party: true, monster_id: 'goblin-warrior' }),
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.speakerIds).toStrictEqual(['t-goblin']);
    expect(scene?.hiddenSpeakerIds).toStrictEqual([]);
    expect(allText(scene)).toContain('languages: understands common, cannot speak\n');
  });

  test('lets no creature without a language speak: the server refuses its speech and the scene says why', async () => {
    const { load } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          foe({
            id: 't-spider',
            label: 'Bicho',
            visible_to_party: true,
            monster_id: 'giant-spider',
          }),
          foe({
            id: 't-goblin',
            label: 'Goblin',
            visible_to_party: true,
            monster_id: 'goblin-warrior',
          }),
          foe({ id: 't-orc', label: 'Orco', visible_to_party: true, monster_id: null }),
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.speakerIds).toStrictEqual(['t-goblin', 't-orc']);
    const text = allText(scene) as string;
    expect(text).toContain(
      '- t-spider "Bicho" (foe) at 1,2, size 1, 0 metres from "Aldara", Araña gigante, CR 1, languages: none\n',
    );
    expect(text).toContain('Guerrero goblin, CR 1/4, languages: common, goblin, may speak');
    const speech = (speakerId: string) => [{ kind: 'speech', speakerId, text: 'Hola' }];
    expect(validateNarration(speech('t-spider'), scene?.speakerIds ?? [])).toStrictEqual({
      ok: false,
      error:
        'block 0: speaker is not in the scene: leave this block out, or tell as narration what is heard',
    });
    expect(validateNarration(speech('t-goblin'), scene?.speakerIds ?? []).ok).toBe(true);
  });

  test('names the hidden ones that may speak once revealed: those the party would see and that can', async () => {
    const hidden = (over: Partial<StoredTokenRow>) =>
      foe({ visible_to_party: true, hidden: true, ...over });
    const { load } = setup(
      worldWith({
        tokens: ok([
          foe({ id: 't-seen', visible_to_party: true }),
          hidden({ id: 't-woman', side: 'neutral' }),
          hidden({ id: 't-bones', monster_id: 'skeleton' }),
          hidden({ id: 't-far', visible_to_party: false }),
          foe({ id: 't-behind', side: 'neutral', visible_to_party: false }),
          foe({ id: 't-tomb', monster_id: 'skeleton', visible_to_party: false }),
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.hiddenSpeakerIds).toStrictEqual(['t-woman']);
    expect(scene?.unseenSpeakerIds).toStrictEqual(['t-behind']);
    expect(Object.keys(scene?.names ?? {})).toStrictEqual([
      't-behind',
      't-bones',
      't-far',
      't-seen',
      't-tomb',
      't-woman',
    ]);
  });

  test('tells the game master of the people of the story out of sight, who may still go along', async () => {
    const person = (id: string, label: string, over: Partial<StoredTokenRow> = {}) =>
      foe({ id, label, side: 'neutral', visible_to_party: false, ...over });
    const { load } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          person('t-marga', 'Marga'),
          person('t-odila', 'Odila', { visible_to_party: true }),
          person('t-brann', 'Brann', { hidden: true }),
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.speakerIds).toStrictEqual(['t-odila']);
    const lines = (allText(scene) as string).split('\n');
    const from = lines.findIndex((line) => line.startsWith('People of the story on the map'));
    expect(lines.slice(from + 1, from + 3)).toStrictEqual([
      '- t-marga "Marga" at 1,2',
      'Secrets of the game master (the players do not know them: never reveal them in narration):',
    ]);
  });

  test('writes and lets speak only what the party sees', async () => {
    const { load } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          foe({ id: 't-seen', label: 'Ogro', visible_to_party: true }),
          foe({ id: 't-unseen', label: 'Acechador', visible_to_party: false }),
          foe({ id: 't-hidden', label: 'Asesino', visible_to_party: true, hidden: true }),
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.speakerIds).toStrictEqual(['t-seen']);
    const text = allText(scene) as string;
    expect(text).toContain(
      '- t-seen "Ogro" (foe) at 1,2, size 1, 0 metres from "Aldara", may speak',
    );
    for (const secret of ['t-unseen', 'Acechador']) {
      expect(text).not.toContain(secret);
    }
    expect(text).not.toContain('- t-hidden');
    expect(text).toContain(
      '- token t-hidden "Asesino" (foe) at 1,2, size 1, is hidden from the players until you reveal it',
    );
  });

  test('tells the game master which tokens are copies, quoted as data, and counts none of them in the party', async () => {
    const copy = tokenRow({
      id: 't-copy',
      x: 2,
      token_secrets: {
        copy_of: 't-aldara',
        real_label: null,
        real_side: null,
        cover_portrait: null,
      },
    });
    const { load } = setup(worldWith({ tokens: ok([tokenRow({}), copy]) }));
    const text = allText(await load()) as string;
    expect(text).toContain('token t-copy is an illusory copy of token t-aldara');
    expect(text.match(/## "Aldara"/g)).toHaveLength(1);
  });

  test('never lists a roll of the game master, sealed or revealed', async () => {
    const sealed = rollRow('sealed', {
      visibility: 'gm',
      outcome: null,
      total: null,
      success: null,
      commitment: 'a'.repeat(64),
    });
    const revealed = rollRow('revealed', {
      visibility: 'gm',
      commitment: 'b'.repeat(64),
      salt: 'c'.repeat(64),
    });
    const { load } = setup(worldWith({ rolls: ok([sealed, revealed, rollRow('open')]) }));
    const text = allText(await load()) as string;
    expect(text).toContain('prueba open');
    expect(text).not.toContain('prueba sealed');
    expect(text).not.toContain('prueba revealed');
  });

  test('lists the public rolls oldest first', async () => {
    const { load } = setup(worldWith({ rolls: ok([rollRow('new'), rollRow('old')]) }));
    expect(sceneOf(await load())).toMatch(
      /Recent public rolls\..*\n- .* for "prueba old": 15, success .*\n- .* for "prueba new": 15, success \(not asked for by you\)$/m,
    );
  });

  test('names a roll with no token by the one character of the person who rolled, else by no one', async () => {
    const { load } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: OTHER_USER }),
          tokenRow({ id: 't-bran-2', character_id: BRAN, label: 'Bran 2', owner_id: OTHER_USER }),
        ]),
        characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
        rolls: ok([
          rollRow('mine', { actor_id: USER }),
          rollRow('twice', { actor_id: OTHER_USER }),
          rollRow('stranger', { actor_id: 'f0000000-0000-4000-8000-000000000009' }),
        ]),
      }),
    );
    const text = sceneOf(await load()) as string;
    expect(text).toContain('- Aldara rolled 1d20+3 for "prueba mine"');
    expect(text).toContain('- Someone rolled 1d20+3 for "prueba twice"');
    expect(text).toContain('- Someone rolled 1d20+3 for "prueba stranger"');
    expect(text).not.toContain(USER);
  });

  test('keeps the sheets of the characters of the party tokens only', async () => {
    const { load, queries } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: OTHER_USER }),
          tokenRow({ id: 't-sheetless', character_id: null, label: 'Sin ficha' }),
          foe({ id: 't-npc', character_id: 'a1000000-0000-4000-8000-0000000000ff' }),
        ]),
        characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
      }),
    );
    const scene = await load();
    expect(queryOf(queries, 'characters')?.steps[1]).toStrictEqual(['in', 'id', [ALDARA, BRAN]]);
    expect(allText(scene)).toContain(`## "Bran" (id ${BRAN}, token t-bran)`);
    expect(allText(scene)).not.toContain('0000000000ff');
  });

  test('skips the token of a character whose owner is not a member of the campaign', async () => {
    const STRANGER = 'd0000000-0000-4000-8000-000000000099';
    const { load, queries } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: STRANGER }),
        ]),
        characters: ok([characterRow(ALDARA, 'Aldara')]),
      }),
    );
    const scene = await load();
    expect(queryOf(queries, 'campaign_members')).toStrictEqual({
      table: 'campaign_members',
      steps: [
        ['select', 'user_id'],
        ['eq', 'campaign_id', CAMPAIGN],
      ],
    });
    expect(queryOf(queries, 'characters')?.steps.slice(1, 3)).toStrictEqual([
      ['in', 'id', [ALDARA, BRAN]],
      ['in', 'owner_id', [USER, OTHER_USER]],
    ]);
    expect(allText(scene)).toContain(`## "Aldara" (id ${ALDARA}`);
    expect(allText(scene)).not.toContain(BRAN);
  });
});

describe('the companions of the party', () => {
  test('are marked as such to the game master, and the humans are not', async () => {
    const { load } = setup(
      worldWith({
        seat_characters: ok([{ character_id: BRAN }]),
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: USER }),
        ]),
        characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
      }),
    );
    const party = (await load('Vamos.'))?.blocks.find((b) => b.content.startsWith('# Party'))
      ?.content as string;
    expect(party).toContain(`## "Bran" (id ${BRAN}, token t-bran, AI companion)`);
    expect(party).toContain(`## "Aldara" (id ${ALDARA}, token t-aldara)`);
    expect((await load('Vamos.'))?.names).toStrictEqual({ 't-aldara': 'Aldara', 't-bran': 'Bran' });
  });

  test('do not make the person who owns their tokens a person with several characters', async () => {
    const { load } = setup(
      worldWith({
        seat_characters: ok([{ character_id: BRAN }]),
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: USER }),
        ]),
        characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
      }),
    );
    expect(allText(await load('Vamos.'))).toContain('[Aldara] Vamos.');
  });
});

describe('the turns given by the caller', () => {
  test('are the recent turns, instead of the ones the input makes', async () => {
    const { load } = setup();
    const scene = await load('Vamos.', USER, [
      { author: 'Aldara', text: 'Entro.' },
      { author: 'Bran', text: 'Te sigo.' },
    ]);
    expect(scene?.blocks.at(-1)?.content).toBe(
      '# Recent turns, oldest first\n[Aldara] Entro.\n[Bran] Te sigo.',
    );
    expect(allText(scene)).not.toContain('Vamos.');
  });

  test('may be none, and then the input is not shown either', async () => {
    const scene = await setup().load('Vamos.', USER, []);
    expect(allText(scene)).not.toContain('Recent turns');
    expect(allText(scene)).not.toContain('Vamos.');
  });
});

describe('who speaks the turn', () => {
  const two = (a: string | null, b: string | null) =>
    worldWith({
      tokens: ok([
        tokenRow({ owner_id: a }),
        tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: b }),
      ]),
      characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
    });
  const turn = async (world: World, userId = USER) =>
    (await setup(world).load('Hola.', userId))?.blocks.at(-1)?.content;

  test('is the character of the one token the person owns', async () => {
    expect(await turn(two(OTHER_USER, USER))).toBe('# Recent turns, oldest first\n[Bran] Hola.');
  });

  test(`is "${UNNAMED_AUTHOR}" when the person owns two tokens`, async () => {
    expect(await turn(two(USER, USER))).toBe(
      `# Recent turns, oldest first\n[${UNNAMED_AUTHOR}] Hola.`,
    );
  });

  test('is the neutral label when the person owns none', async () => {
    expect(await turn(two(OTHER_USER, null))).toBe(
      `# Recent turns, oldest first\n[${UNNAMED_AUTHOR}] Hola.`,
    );
    expect(UNNAMED_AUTHOR).toBe('Jugador');
  });
});

describe('the table settings of the campaign', () => {
  const withCampaign = (over: Parameters<typeof campaignRow>[0]) =>
    setup(worldWith({ boards: ok(boardRow({ campaigns: campaignRow(over) })) }));

  test('tell the game master how to play and who runs the table', async () => {
    const { load } = withCampaign({
      play_mode: 'heroe',
      gm_mode: 'copiloto',
      lines: ['arañas'],
      veils: ['tortura'],
      romance: true,
    });
    const scene = await load();
    const settings = scene?.blocks.find((b) => b.content.startsWith('# Table settings'));
    expect(settings?.content).toContain('Hero mode');
    expect(settings?.content).toContain('- "arañas"');
    expect(settings?.content).toContain('- "tortura"');
    expect(settings?.content).toContain('Romance between characters is allowed.');
    expect(scene?.gmMode).toBe('copiloto');
    expect(scene?.sparesFallen).toBe(false);
  });

  test('say in which unit to count the distances, and how big a cell is in it', async () => {
    const metres = await withCampaign({}).load();
    const feet = await withCampaign({ distance_unit: 'ft' }).load();
    const text = (scene: typeof metres, start: string) =>
      scene?.blocks.find((b) => b.content.startsWith(start))?.content;
    expect(text(metres, '# Table settings')).toContain('in metres, 1.5 m to a cell');
    expect(text(metres, '# Current scene')).toContain('cells, 1.5 metres each.');
    expect(text(feet, '# Table settings')).toContain('in feet, 5 feet to a cell');
    expect(text(feet, '# Current scene')).toContain('cells, 5 feet each.');
    expect(text(feet, '# Party')).toContain('speed 30 ft,');
  });

  test.each([['an unknown play mode', { play_mode: 'dificil' }]])(
    'are refused with %s',
    async (_name, over) => {
      await expect(withCampaign(over as Parameters<typeof campaignRow>[0]).load()).rejects.toThrow(
        'scene lookup failed',
      );
    },
  );
});

describe('the dossier of the campaign', () => {
  const dossierBlock = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
    scene?.blocks.find((b) => b.content.startsWith('# Campaign dossier'));

  test('is told to the game master, in the cached prefix after the rules', async () => {
    const scene = await setup(
      worldWith({ campaign_dossiers: ok({ data: asJson(makeDossier()) }) }),
    ).load();
    expect(scene?.blocks.map((b) => [b.kind, b.cacheable, b.content.split('\n')[0]])).toStrictEqual(
      [
        ['rules', true, expect.stringMatching(/^You are the game master/)],
        ['rules', true, '# Table settings'],
        ['rules', true, '# Rules in play: D&D · SRD 5.2'],
        ['rules', true, '# Campaign dossier'],
        ['scene', false, '# Party'],
        ['scene', false, '# Current scene, as the party sees it'],
        ['scene', false, '# The other places'],
      ],
    );
    expect(scene?.sparesFallen).toBe(true);
    expect(dossierBlock(scene)?.content).toBe(renderDossier(makeDossier()));
  });

  test('of the largest size still leaves room for the turn inside the context budget', async () => {
    const [secret] = makeDossier().secrets;
    const largest = makeDossier({
      secrets: Array.from({ length: 21 }, (_, n) => ({
        ...(secret as NonNullable<typeof secret>),
        id: `d0551e00-0000-4000-8000-${String(n + 1).padStart(12, '0')}`,
        text: 'a'.repeat(1000),
        revealWhen: '',
      })),
    });
    const scene = await setup(worldWith({ campaign_dossiers: ok({ data: asJson(largest) }) })).load(
      'Abro la puerta.',
    );
    const tokens = (scene?.blocks ?? []).reduce((sum, b) => sum + estimateTokens(b.content), 0);
    expect(dossierBlock(scene)?.content.length).toBeGreaterThan(21_000);
    expect(scene?.blocks.map((b) => b.content)).toContain(
      '# Recent turns, oldest first\n[Aldara] Abro la puerta.',
    );
    expect(tokens).toBeLessThanOrEqual(SCENE_BUDGET.total);
  });

  test('goes on without a dossier that cannot be read, and says so', async () => {
    for (const data of [{ ...asJson(makeDossier()), title: '' }, 'text', { junk: 1 }, null]) {
      const scene = await setup(worldWith({ campaign_dossiers: ok({ data }) })).load('Hola.');
      expect(dossierBlock(scene)).toBeUndefined();
      expect(
        scene?.blocks.filter((b) => b.content === 'Campaign dossier: unreadable, ignored.'),
      ).toStrictEqual([
        { kind: 'rules', content: 'Campaign dossier: unreadable, ignored.', cacheable: true },
      ]);
      expect(scene?.blocks.at(-1)?.content).toBe('# Recent turns, oldest first\n[Aldara] Hola.');
    }
  });

  test('fails the turn when the database cannot be read', async () => {
    await expect(
      setup(worldWith({ campaign_dossiers: { data: null, error: { code: 'XX000' } } })).load(),
    ).rejects.toThrow('scene lookup failed');
  });
});

describe('the props of the scene', () => {
  const SARCOPHAGUS: PlacedProp = {
    id: 'p-sarcophagus',
    propId: 'sarcophagus',
    x: 1,
    y: 1,
    rotation: 0,
  };
  const TABLE: PlacedProp = { id: 'p-table', propId: 'table', x: 5, y: 3, rotation: 0 };
  const furnished = (fog: boolean) =>
    boardRow({
      map_snapshot: JSON.parse(
        JSON.stringify(packMap({ ...openMap(8, 5), fog, props: [SARCOPHAGUS, TABLE] })),
      ),
    });
  const exploredAt = (...cells: number[]) => {
    const memory = emptyFog(8, 5);
    for (const index of cells)
      memory.bits[index >> 3] = (memory.bits[index >> 3] as number) | (1 << (index & 7));
    return ok({ explored: encodeFog(memory) });
  };
  const objects = async (world: World) =>
    (sceneOf(await setup(world).load()) as string)
      .split('\n')
      .filter((line) => line.includes(' "S') || line.includes(' "M'));

  test('lists those over a cell the party has explored, and not the others', async () => {
    const lines = await objects(
      worldWith({ boards: ok(furnished(true)), fog: exploredAt(1 * 8 + 1) }),
    );
    expect(lines).toStrictEqual([
      '- p-sarcophagus "Sarcófago" at 1,1, 1x2, half cover (+2), blocks movement',
    ]);
  });

  test('reads the memory of the party of the board, and only when there are props and fog', async () => {
    const { load, queries } = setup(worldWith({ boards: ok(furnished(true)), fog: exploredAt(9) }));
    await load();
    expect(queries.filter(({ table }) => table === 'fog')).toStrictEqual([
      {
        table: 'fog',
        steps: [
          ['select', 'explored'],
          ['eq', 'board_id', BOARD],
          ['eq', 'group_key', 'party'],
          ['maybeSingle'],
        ],
      },
    ]);
    const noFog = setup(worldWith({ boards: ok(furnished(false)) }));
    await noFog.load();
    expect(noFog.queries.some(({ table }) => table === 'fog')).toBe(false);
  });

  test('lists none when the party has explored nothing, or the memory cannot be read', async () => {
    for (const fog of [ok(null), ok({ explored: 'no es base64' }), exploredAt()]) {
      expect(await objects(worldWith({ boards: ok(furnished(true)), fog }))).toStrictEqual([]);
    }
  });

  test('tells of the doors the party has explored, and of no other', async () => {
    const door = (map: GridMap, x: number) =>
      withEdge(map, { x, y: 0 }, { x: x + 1, y: 0 }, { kind: 'door', state: 'closed' });
    const boards = boardRow({
      map_snapshot: JSON.parse(
        JSON.stringify(packMap({ ...door(door(openMap(8, 5), 1), 5), fog: true })),
      ),
    });
    const scene = sceneOf(
      await setup(worldWith({ boards: ok(boards), fog: exploredAt(1) })).load(),
    );
    expect(scene).toContain('- closed between 1,0 and 2,0');
    expect(scene).not.toContain('between 5,0');
    const foe = tokenRow({
      id: 't-foe',
      side: 'foe',
      character_id: null,
      x: 6,
      y: 0,
      label: 'Gul',
    });
    const both = worldWith({
      boards: ok(boards),
      fog: exploredAt(1, 5),
      tokens: ok([tokenRow({}), foe]),
    });
    const doors = (sceneOf(await setup(both).load()) as string).match(/- closed between .*/g);
    expect(doors).toStrictEqual(['- closed between 1,0 and 2,0', '- closed between 5,0 and 6,0']);
  });

  test('names to the game master the rooms seen and those a known door leads to', async () => {
    const door = { kind: 'door', state: 'closed' } as const;
    const map = withEdge(openMap(8, 5), { x: 1, y: 0 }, { x: 2, y: 0 }, door);
    const boards = boardRow({
      map_snapshot: JSON.parse(JSON.stringify(packMap({ ...map, fog: true }))),
    });
    const asked: string[] = [];
    const rooms: RoomsReader = async (boardId) => {
      asked.push(boardId);
      return [
        { name: 'Nave', cells: [0, 1] },
        { name: 'Cripta', cells: [2, 3] },
        { name: 'Pozo', cells: [39] },
      ];
    };
    const world = worldWith({ boards: ok(boards), fog: exploredAt(1) });
    const { load } = setup(world, 'srd', undefined, undefined, undefined, rooms);
    const scene = sceneOf(await load()) as string;
    expect(asked).toStrictEqual([BOARD]);
    expect(scene).toContain('- "Nave" columns 0-1, rows 0-0');
    expect(scene).toContain('- closed between 1,0 and 2,0, from "Nave" to "Cripta" (unseen)');
    expect(scene).not.toContain('- "Cripta"');
    expect(scene).not.toContain('Pozo');
    expect(scene.match(/Doors in sight/g)).toHaveLength(1);
  });

  test('fails the turn when the memory cannot be read from the database', async () => {
    await expect(
      setup(
        worldWith({ boards: ok(furnished(true)), fog: { data: null, error: { code: 'XX000' } } }),
      ).load(),
    ).rejects.toThrow('scene lookup failed');
  });
});

describe('what is missing or broken', () => {
  test('leaves out a sheet that can no longer be read, and keeps the rest of the party', async () => {
    const { load } = setup(
      worldWith({
        tokens: ok([
          tokenRow({}),
          tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran', owner_id: OTHER_USER }),
        ]),
        characters: ok([
          characterRow(BRAN, 'Bran'),
          { ...characterRow(ALDARA, 'Aldara'), data: {} },
        ]),
      }),
    );
    const party = (await load())?.blocks.find((b) => b.content.startsWith('# Party'))?.content;
    expect(party).toContain('Bran');
    expect(party).not.toContain('Aldara');
  });

  test("is null when the board is not the campaign's", async () => {
    const { load, loaded } = setup(worldWith({ boards: ok(null) }));
    expect(await load()).toBeNull();
    expect(loaded).toStrictEqual([]);
  });

  test('fails on a lookup that fails or answers nothing', async () => {
    const failing: Reply = { data: [], error: { code: 'XX000' } };
    const empty: Reply = { data: null, error: null };
    for (const table of ['tokens', 'rolls', 'campaign_members', 'characters'] as const) {
      for (const reply of [failing, empty]) {
        await expect(setup(worldWith({ [table]: reply })).load()).rejects.toThrow(
          'scene lookup failed',
        );
      }
    }
    await expect(
      setup(worldWith({ boards: { data: boardRow(), error: { code: 'XX000' } } })).load(),
    ).rejects.toThrow('scene lookup failed');
  });
});

describe('the number of rolls', () => {
  test('lists every roll the query gave, ten at the most', async () => {
    const rows = Array.from({ length: RECENT_ROLLS }, (_, i) => rollRow(`r${i}`));
    const text = sceneOf(await setup(worldWith({ rolls: ok(rows) })).load()) as string;
    expect(text.match(/ for "prueba /g)).toHaveLength(RECENT_ROLLS);
  });
});

describe('the combat in the scene of the game master', () => {
  test('is read from the server as the game master, whatever the step is, and written after the scene', async () => {
    const combat = createFakeCombatReader(combatBrief());
    const scene = await setup(worldWith(), 'srd', combat).load('Atacamos.');
    expect(combat.asked).toStrictEqual([[CAMPAIGN, 'gm']]);
    const heads = scene?.blocks.map((b) => b.content.split('\n')[0]);
    expect(heads?.slice(-3)).toStrictEqual([
      '# Current scene, as the party sees it',
      '# Combat',
      '# Recent turns, oldest first',
    ]);
    expect(scene?.blocks.find((b) => b.content.startsWith('# Combat'))?.content).toContain(
      'Round 2.',
    );
  });

  test('leaves what each has to mend with to the turn, and tells it on the sheet with none', async () => {
    const sheetOf = async (combat: ReturnType<typeof createFakeCombatReader>) => {
      const asked: unknown[] = [];
      combat.healing = async (table, tokens) => {
        asked.push(table);
        const left = [{ id: 'second-wind', left: 1, max: 2, cost: 1 } as const];
        return new Map(tokens.map(({ id }) => [id, left]));
      };
      const scene = await setup(worldWith(), 'srd', combat).load();
      const party = scene?.blocks.find((b) => b.content.startsWith('# Party'))?.content;
      return { asked, told: party?.includes('second-wind (1 of 2)') };
    };
    expect(await sheetOf(createFakeCombatReader())).toStrictEqual({
      asked: [{ campaignId: CAMPAIGN, profileId: full.id }],
      told: true,
    });
    expect(await sheetOf(createFakeCombatReader(combatBrief()))).toStrictEqual({
      asked: [],
      told: false,
    });
  });

  test('is not asked for when there is no scene to play', async () => {
    const combat = createFakeCombatReader(combatBrief());
    expect(await setup(worldWith(), 'none', combat).load()).toBeNull();
    expect(combat.asked).toStrictEqual([]);
  });
});

describe('the ground the game master is told of', () => {
  const rocky = (
    fog: boolean,
    width = 8,
    cells: readonly [number, number][] = [
      [3, 2],
      [6, 4],
    ],
  ) =>
    boardRow({
      map_snapshot: JSON.parse(
        JSON.stringify(
          packMap(
            cells.reduce((map, [x, y]) => withTerrain(map, { x, y }, 'impassable'), {
              ...openMap(width, 5),
              fog,
            }),
          ),
        ),
      ),
    });
  const groundOf = async (world: World) => {
    const text = sceneOf(await setup(world).load()) as string;
    const at = text.indexOf('Ground near');
    return at === -1 ? null : text.slice(at).split('\n').slice(1, 6);
  };

  test('is all of the ground near the party, explored or not, since it knows the whole map', async () => {
    const lines = await groundOf(worldWith({ boards: ok(rocky(true)) }));
    expect(lines).toStrictEqual(['0: 0-7', '1: 0-7', '2: 0-2,4-7', '3: 0-7', '4: 0-5,7']);
  });

  test('is drawn around a creature in sight and not around one that is hidden', async () => {
    const foe = tokenRow({
      id: 't-foe',
      side: 'foe',
      character_id: null,
      x: 52,
      y: 0,
      label: 'Gul 1',
    });
    const world = (hidden: boolean) =>
      worldWith({
        boards: ok(rocky(true, 60, [[53, 0]])),
        tokens: ok([tokenRow({}), { ...foe, hidden }]),
      });
    expect(await groundOf(world(true))).toBeNull();
    expect((await groundOf(world(false)))?.[0]).toBe('0: 0-52,54-59');
  });

  test('tells the chasms that the party knows, after the ground', async () => {
    const map = (fog: boolean) => ({ ...setFloor(openMap(8, 5), [11, 12], 'chasm'), fog });
    const told = async (fog: boolean) => {
      const board = boardRow({
        map_snapshot: JSON.parse(JSON.stringify(packMap(map(fog)))),
        schema_version: MAP_SCHEMA_VERSION,
      });
      return sceneOf(await setup(worldWith({ boards: ok(board) })).load()) as string;
    };
    expect(await told(false)).toMatch(/4: 0-7\nA chasm 30 feet deep .*:\n1: 3-4/);
    expect(await told(true)).not.toContain('A chasm');
  });
});

describe('the sessions before', () => {
  const session = (number: number, over: Record<string, unknown> = {}) => ({
    number,
    summary: `Para el grupo ${number}.`,
    summary_gm: `Para el máster ${number}: el cultista es ${number}.`,
    ...over,
  });
  const withSessions = (rows: unknown[], numbers = rows.length) =>
    worldWith({
      boards: ok(
        boardRow({
          campaigns: campaignRow({
            game_sessions: Array.from({ length: numbers }, (_, index) => ({ number: index + 1 })),
          }),
        }),
      ),
      game_sessions: ok(rows),
    });
  const summariesOf = (scene: Awaited<ReturnType<ReturnType<typeof setup>['load']>>) =>
    scene?.blocks.find((b) => b.content.startsWith('# Earlier sessions'));

  test('asks for nothing more when the table has no session, and the context is the one it always was', async () => {
    const { load, queries } = setup();
    const scene = await load('Abro la puerta.');
    expect(queries.some(({ table }) => table === 'game_sessions')).toBe(false);
    expect(scene?.blocks.map((b) => [b.kind, b.cacheable, b.content.split('\n')[0]])).toStrictEqual(
      [
        ['rules', true, expect.stringContaining('You are')],
        ['rules', true, '# Table settings'],
        ['rules', true, '# Rules in play: D&D · SRD 5.2'],
        ['scene', false, '# Party'],
        ['scene', false, '# Current scene, as the party sees it'],
        ['turns', false, '# Recent turns, oldest first'],
      ],
    );
  });

  test('reads the newest summaries for the game master, with its own version, once and apart', async () => {
    const { load, queries } = setup(withSessions([session(2), session(1)]));
    await load();
    expect(queries.filter(({ table }) => table === 'game_sessions')).toStrictEqual([
      {
        table: 'game_sessions',
        steps: [
          ['select', 'number, ended_at, summary, summary_gm, session_notes(text)'],
          ['eq', 'campaign_id', CAMPAIGN],
          ['order', 'number', { ascending: false }],
          ['limit', 10],
        ],
      },
    ]);
  });

  test('falls back to the summary of the group for a session that has none of its own, and skips one with neither', async () => {
    const scene = await setup(
      withSessions([
        session(3, { summary: null, summary_gm: null }),
        session(2, { summary_gm: null }),
        session(1, { summary: null }),
      ]),
    ).load();
    expect(summariesOf(scene)?.content.split('\n').slice(2)).toStrictEqual([
      'Session 1: "Para el máster 1: el cultista es 1."',
      'Session 2: "Para el grupo 2."',
    ]);
  });

  test('fails the turn when the summaries cannot be read, never goes on without them', async () => {
    const world = withSessions([session(1)]);
    await expect(
      setup({ ...world, game_sessions: { data: null, error: { code: 'x' } } }).load(),
    ).rejects.toThrow('session memory lookup failed');
    await expect(setup({ ...world, game_sessions: ok(null) }).load()).rejects.toThrow(
      'session memory lookup failed',
    );
  });
});

describe('what the game master is told after the party looked', () => {
  const REQUEST = 'e0000000-0000-4000-8000-000000000001';
  const DEEP = 'La losa que cede';

  const secret = (cells: number[]): Zone => ({
    id: 'losa-secreta',
    kind: 'secret',
    name: DEEP,
    dc: 18,
    skillId: null,
    cells,
    clue: { text: 'Un rastro de polvo en la piedra', sense: 'sight', feet: 10 },
  });

  /** The AI that plays the game master has Aldara search with the roll `natural`; the scene it reads next is what comes out. */
  async function afterSearch(zones: Zone[], natural: number) {
    const map: GridMap = { ...openMap(8, 8), fog: false, ambientLight: 'bright', zones };
    const boards = createFakeBoardStore(
      board({ tokens: [boardToken({ id: 't-aldara', ownerId: USER, x: 1, y: 2 })] }, map),
    );
    const combats = createFakeCombats(boards);
    const roller: CombatRoller = async (request) => ({
      ok: true,
      roll: { id: `roll-${request.requestKey}`, spec: request.spec, total: natural + 2, natural },
    });
    const core = createSearchCore({
      store: boards,
      searches: createFakeSearchStore(boards, combats),
      combats,
      roller,
      notice: {
        perceptionFor: () => srdPerception,
        skills: { of: async () => new Map([['perception', 2]]) },
      },
      visionFor,
      combatFor: () => srdCombat,
      sha256: webCryptoSha256,
    });
    const answer = await core(AI_GM_SEARCH, boards.board, {
      tokenId: 't-aldara',
      requestKey: REQUEST,
    });
    const { load } = setup(
      worldWith(),
      'srd',
      createFakeCombatReader(),
      createFoundReader({ store: boards }),
    );
    return { answer, text: allText(await load('¿Qué encuentra?')) as string };
  }

  test('is the same after a search that failed as after one with nothing to find, word for word', async () => {
    const nothing = await afterSearch([], 5);
    const missed = await afterSearch([secret([2 + 2 * 8])], 5);
    expect(missed.answer).toStrictEqual(nothing.answer);
    expect(missed.text).toBe(nothing.text);
  });

  test('has nothing of what is there and was not found: not the zone, its name, its words nor its difficulty', async () => {
    const { text } = await afterSearch([secret([2 + 2 * 8])], 5);
    expect(text).not.toContain('Found by the party');
    for (const leak of [DEEP, 'losa-secreta', 'rastro']) {
      expect(text).not.toContain(leak);
    }
  });

  test('tells what was found, where and by whom, with its words, and never the difficulty', async () => {
    const { answer, text } = await afterSearch([secret([2 + 2 * 8])], 17);
    expect(answer).toMatchObject({ ok: true, found: true });
    expect(text).toContain(
      '- losa-secreta secret at 2,2, 1 cell, found by "Aldara": "Un rastro de polvo en la piedra" (sight)',
    );
    expect(text).not.toContain(DEEP);
    expect(text).not.toMatch(/\b(18|19)\b|score|"dc"|difficulty/i);
  });
});
