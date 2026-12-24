import { describe, expect, test } from 'vitest';
import { validateNarration } from '../../../src/application/ai/narration';
import { renderDossier } from '../../../src/application/ai/renderContext';
import { estimateTokens } from '../../../src/application/ai/tokenEstimate';
import { encodeFog } from '../../../src/application/board/fogCodec';
import { packMap } from '../../../src/application/board/mapCodec';
import { toColumns } from '../../../src/application/character/characterDto';
import { webCryptoSha256 } from '../../../src/application/dice/verifyCommitment';
import { SUMMARY_MAX_LENGTH } from '../../../src/application/table/sessions';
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
import { AI_GM_SEARCH, createSearchCore } from '../../../src/server/board/searchHandler';
import type { CombatRoller } from '../../../src/server/combat/combatRoller';
import { combatBrief, full } from '../../application/ai/contextFixtures';
import { MAREA, TOWN } from '../../domain/ambient/townFixtures';
import { openMap, withTerrain } from '../../domain/board/moveFixtures';
import {
  asJson,
  id,
  makeDossier,
  makeLinkedDossier,
} from '../../domain/campaign/dossier/dossierFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { homebrew } from '../../domain/character/homebrewFixtures';
import { createFakeBoardStore } from '../../fakes/fakeBoardStore';
import { createFakeCombatReader } from '../../fakes/fakeCombatReader';
import { createFakeCombats } from '../../fakes/fakeCombats';
import { createFakeFoundReader } from '../../fakes/fakeFoundReader';
import { createFakeRests } from '../../fakes/fakeRests';
import { createFakeSearchStore } from '../../fakes/fakeSearchStore';
import { projectColumns } from '../../fakes/projectColumns';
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

const tokenRow = (over: Partial<StoredTokenRow>): StoredTokenRow => ({
  id: 't-aldara',
  side: 'party',
  owner_id: USER,
  character_id: ALDARA,
  x: 1,
  y: 2,
  size: 1,
  category: 'medium',
  label: 'Aldara',
  ambient_script: null,
  speed_feet: 30,
  darkvision_feet: 0,
  light: null,
  visible_to_party: true,
  hidden: false,
  ...over,
});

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
) {
  const { api, queries } = fakeClient(world);
  const loaded: string[] = [];
  const profiles: RuleProfiles = {
    load: async (id) => {
      loaded.push(id);
      return profile === 'srd' ? full : null;
    },
  };
  const source = createServerSceneSource({ api, profiles, ambientScripts, combat, found, rests });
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

  test('tells who is in the short rest that is open, only those of the party it knows', async () => {
    const world = worldWith({
      tokens: ok([tokenRow({}), tokenRow({ id: 't-bran', character_id: BRAN, label: 'Bran' })]),
      characters: ok([characterRow(ALDARA, 'Aldara'), characterRow(BRAN, 'Bran')]),
    });
    const rests = createFakeRests(2, [BRAN, 'someone-far-away']);
    const text = sceneOf(
      await setup(world, 'srd', createFakeCombatReader(), createFakeFoundReader(), rests).load(),
    );
    expect(text).toContain('A short rest is open: "Bran" may spend hit dice, one at a time.');
    expect(text).not.toContain('"Aldara" may spend');
  });

  test('tells the exhaustion of each character of the party, from the token', async () => {
    const world = worldWith({ tokens: ok([tokenRow({ exhaustion: 3 })]) });
    const party = (await setup(world).load())?.blocks.find((b) => b.content.startsWith('# Party'));
    expect(party?.content).toMatch(/passive Perception \d+, exhaustion 3\n/);
  });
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
          ['select', '*'],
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
      expect(text).toContain('- t-near "Guardia del puente" (ambient) at 1,2, size 1, may speak');
      expect(text).not.toContain('Guardia lejana');
      expect(text).not.toContain('t-far');
      expect(ambientBlock(scene)?.content).not.toContain('t-far');
    });

    test('says nothing of them when none carries a script', async () => {
      const { load } = setup();
      expect(ambientBlock(await load())).toBeUndefined();
    });
  });

  test('asks for the rules of the profile of the campaign', async () => {
    const { load, loaded } = setup();
    await load();
    expect(loaded).toStrictEqual(['srd-5.2']);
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
        'Tokens in sight (id, label, side, column and row of the top left cell):',
        '- t-aldara "Aldara" (party) at 1,2, size 1',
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

  test('has no turn when the person said nothing', async () => {
    const { load } = setup();
    const scene = await load(null);
    expect(scene?.blocks.map((b) => b.content.split('\n')[0])).not.toContain(
      '# Recent turns, oldest first',
    );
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
      '- t-spider "Bicho" (foe) at 1,2, size 1, Araña gigante, CR 1, languages: none\n',
    );
    expect(text).toContain('Guerrero goblin, CR 1/4, languages: common, goblin, may speak');
    const speech = (speakerId: string) => [{ kind: 'speech', speakerId, text: 'Hola' }];
    expect(validateNarration(speech('t-spider'), scene?.speakerIds ?? [])).toStrictEqual({
      ok: false,
      error: 'block 0: speaker is not in the scene',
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
        ]),
      }),
    );
    const scene = await load('Miro.');
    expect(scene?.hiddenSpeakerIds).toStrictEqual(['t-woman']);
    expect(Object.keys(scene?.names ?? {})).toStrictEqual([
      't-seen',
      't-woman',
      't-bones',
      't-far',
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
    expect(text).toContain('- t-seen "Ogro" (foe) at 1,2, size 1, may speak');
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
      token_secrets: { copy_of: 't-aldara', real_label: null, real_side: null },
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
      /Recent public rolls:\n- .* for "prueba old": 15, success\n- .* for "prueba new": 15, success$/,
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

  test('leaves out a party token whose character is not found', async () => {
    const { load } = setup(worldWith({ characters: ok([]) }));
    const scene = await load();
    expect(allText(scene)).not.toContain('## "Aldara"');
    expect(allText(scene)).toContain('- t-aldara "Aldara" (party)');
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

  test('has an empty party when no token is of the party', async () => {
    const { load, queries } = setup(worldWith({ tokens: ok([foe({ id: 't-1' })]) }));
    const scene = await load();
    expect(queryOf(queries, 'characters')?.steps[1]).toStrictEqual(['in', 'id', []]);
    expect(scene?.blocks.find((b) => b.content.startsWith('# Party'))?.content).toBe('# Party');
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

  test('say how long the replies are, brief by default', async () => {
    const brief = await withCampaign({}).load();
    const detailed = await withCampaign({ reply_length: 'detallado' }).load();
    const settings = (scene: typeof brief) =>
      scene?.blocks.find((b) => b.content.startsWith('# Table settings'))?.content;
    expect(settings(brief)).toContain('Reply length: brief.');
    expect(settings(detailed)).toContain('Reply length: detailed.');
  });

  test('say gmMode ia by default', async () => {
    expect((await setup().load())?.gmMode).toBe('ia');
  });

  test('say humano when a person runs the table', async () => {
    expect((await withCampaign({ gm_mode: 'humano' }).load())?.gmMode).toBe('humano');
  });

  test.each([
    ['an unknown play mode', { play_mode: 'dificil' }],
    ['an unknown gm mode', { gm_mode: 'robot' }],
    ['no play mode', { play_mode: null }],
    ['lines that are not a list', { lines: 'arañas' }],
    ['lines with something that is not text', { lines: ['a', 3] }],
    ['veils that are not a list', { veils: null }],
    ['veils with something that is not text', { veils: [null] }],
    ['a romance that is not a boolean', { romance: 'yes' }],
    ['a unit that is not one', { distance_unit: 'yd' }],
    ['no unit', { distance_unit: undefined }],
    ['a reply length that is not one', { reply_length: 'largo' }],
    ['no reply length', { reply_length: undefined }],
    ['colours that are not three', { bar_colors: ['#111111'] }],
    ['no colours', { bar_colors: undefined }],
  ])('are refused with %s', async (_name, over) => {
    await expect(withCampaign(over as Parameters<typeof campaignRow>[0]).load()).rejects.toThrow(
      'scene lookup failed',
    );
  });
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
      ],
    );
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
    expect(scene?.blocks.at(-1)?.content).toBe(
      '# Recent turns, oldest first\n[Aldara] Abro la puerta.',
    );
    expect(tokens).toBeLessThanOrEqual(SCENE_BUDGET.total);
  });

  test('is left out when the campaign has none', async () => {
    expect(dossierBlock(await setup().load())).toBeUndefined();
  });

  test('is read cleaned, as a person would have saved it', async () => {
    const scene = await setup(
      worldWith({
        campaign_dossiers: ok({ data: { ...asJson(makeDossier()), title: ' La mina\u0000 ' } }),
      }),
    ).load();
    expect(dossierBlock(scene)?.content).toContain('Title: "La mina"');
  });

  test('reads a dossier with links as the game master renders it', async () => {
    const scene = await setup(
      worldWith({ campaign_dossiers: ok({ data: asJson(makeLinkedDossier()) }) }),
    ).load();
    expect(dossierBlock(scene)?.content).toBe(renderDossier(makeLinkedDossier()));
  });

  test('says which place of the dossier the board is when it was made from the map of one', async () => {
    const scene = await setup(
      worldWith({
        boards: ok(boardRow({ source_map_id: id(90) })),
        campaign_dossiers: ok({ data: asJson(makeLinkedDossier()) }),
      }),
    ).load();
    expect(sceneOf(scene)).toContain(
      `\nPlace of the dossier the party is in: "El pozo" (id ${id(2)})`,
    );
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

  test('lists a prop of which the party has explored only one of its cells', async () => {
    const lines = await objects(
      worldWith({ boards: ok(furnished(true)), fog: exploredAt(2 * 8 + 1) }),
    );
    expect(lines).toHaveLength(1);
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

  test('lists all of them on a map with no fog', async () => {
    expect(await objects(worldWith({ boards: ok(furnished(false)) }))).toHaveLength(2);
  });

  test('lists none when the party has explored nothing, or the memory cannot be read', async () => {
    for (const fog of [ok(null), ok({ explored: 'no es base64' }), exploredAt()]) {
      expect(await objects(worldWith({ boards: ok(furnished(true)), fog }))).toStrictEqual([]);
    }
  });

  test('says nothing of objects on a map that has none', async () => {
    expect(sceneOf(await setup().load())).not.toContain('Objects in sight');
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
  test("is null when the board is not the campaign's", async () => {
    const { load, loaded } = setup(worldWith({ boards: ok(null) }));
    expect(await load()).toBeNull();
    expect(loaded).toStrictEqual([]);
  });

  test('is null when the board has no campaign row', async () => {
    const { load } = setup(worldWith({ boards: ok(boardRow({ campaigns: null })) }));
    expect(await load()).toBeNull();
  });

  test('is null when the profile has no rules', async () => {
    const { load, queries } = setup(worldWith(), 'none');
    expect(await load()).toBeNull();
    expect(queries.map((q) => q.table)).toStrictEqual(['boards']);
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

  test('fails on a map or a roll that cannot be read', async () => {
    const bad = [{ boards: ok(boardRow({ schema_version: 99 })) }, { rolls: ok([{ id: 'x' }]) }];
    for (const over of bad) {
      await expect(setup(worldWith(over)).load()).rejects.toThrow('scene lookup failed');
    }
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

  test('leaves the scene as it was when there is no combat', async () => {
    const quiet = await setup().load('Atacamos.');
    expect(quiet?.blocks.some((b) => b.content.startsWith('# Combat'))).toBe(false);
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

  test('asks for no memory of the party, which it does not need', async () => {
    const { load, queries } = setup(worldWith({ boards: ok(rocky(true)) }));
    await load();
    expect(queries.some(({ table }) => table === 'fog')).toBe(false);
  });

  test('is nothing on a map with no rock near anybody', async () => {
    expect(await groundOf(worldWith({ boards: ok(rocky(true, 30, [[25, 0]])) }))).toBeNull();
  });

  test('is drawn around a creature in sight and not around one that is hidden', async () => {
    const foe = tokenRow({
      id: 't-foe',
      side: 'foe',
      character_id: null,
      x: 20,
      y: 0,
      label: 'Gul 1',
    });
    const world = (hidden: boolean) =>
      worldWith({
        boards: ok(rocky(true, 30, [[21, 0]])),
        tokens: ok([tokenRow({}), { ...foe, hidden }]),
      });
    expect(await groundOf(world(true))).toBeNull();
    expect((await groundOf(world(false)))?.[0]).toBe('0: 0-7,14-20,22-26');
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

  test('reads the newest ready summaries for the game master, with its own version, once and apart', async () => {
    const { load, queries } = setup(withSessions([session(2), session(1)]));
    await load();
    expect(queries.filter(({ table }) => table === 'game_sessions')).toStrictEqual([
      {
        table: 'game_sessions',
        steps: [
          ['select', 'number, summary, summary_gm'],
          ['eq', 'campaign_id', CAMPAIGN],
          ['eq', 'summary_state', 'ready'],
          ['order', 'number', { ascending: false }],
          ['limit', 10],
        ],
      },
    ]);
  });

  test('tells the game master its version, oldest first, in the cached prefix after the rules', async () => {
    const scene = await setup(withSessions([session(2), session(1)])).load();
    const kinds = scene?.blocks.map((b) => b.content.split('\n')[0]);
    expect(kinds?.indexOf('# Earlier sessions')).toBe(3);
    expect(summariesOf(scene)).toMatchObject({ kind: 'rules', cacheable: true });
    const lines = summariesOf(scene)?.content.split('\n').slice(2);
    expect(lines).toStrictEqual([
      'Session 1: "Para el máster 1: el cultista es 1."',
      'Session 2: "Para el máster 2: el cultista es 2."',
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

  test('leaves the block out when no summary is ready', async () => {
    const scene = await setup(withSessions([], 1)).load('Hola.');
    expect(summariesOf(scene)).toBeUndefined();
    const plain = await setup().load('Hola.');
    expect(JSON.stringify(scene?.blocks)).toBe(JSON.stringify(plain?.blocks));
  });

  test('keeps the newest whole, even the longest and with every character escaped, and drops older ones that do not fit', async () => {
    const worst = '"'.repeat(SUMMARY_MAX_LENGTH);
    const scene = await setup(
      withSessions([
        session(3, { summary_gm: worst }),
        session(2, { summary_gm: worst }),
        session(1, { summary_gm: 'Corto.' }),
      ]),
    ).load();
    const text = summariesOf(scene)?.content as string;
    expect(text).toContain(`Session 3: ${JSON.stringify(worst)}`);
    expect(text).not.toContain('Session 2:');
    expect(text).not.toContain('Session 1:');
    expect(estimateTokens(text)).toBeLessThanOrEqual(SCENE_BUDGET.summaries);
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
