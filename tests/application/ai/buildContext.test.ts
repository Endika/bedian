import { describe, expect, test } from 'vitest';
import {
  buildContext,
  type ContextInput,
  WALKS_ARE_MOVES,
} from '../../../src/application/ai/buildContext';
import { GM_INSTRUCTIONS } from '../../../src/application/ai/gmInstructions';
import { renderCombat } from '../../../src/application/ai/renderCombat';
import {
  renderCurrentPlace,
  renderDossier,
  renderElsewhere,
} from '../../../src/application/ai/renderDossier';
import { renderParty } from '../../../src/application/ai/renderParty';
import { renderRules } from '../../../src/application/ai/renderRules';
import { renderScene } from '../../../src/application/ai/renderScene';
import {
  renderReplyLength,
  renderTableSettings,
} from '../../../src/application/ai/renderTableSettings';
import { renderSummaries, renderTurns } from '../../../src/application/ai/renderTurns';
import { estimateTokens } from '../../../src/application/ai/tokenEstimate';
import type { BoardToken } from '../../../src/domain/board/BoardToken';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import type { CombatBrief } from '../../../src/domain/combat/CombatBrief';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { boardToken } from '../../server/board/boardFixtures';
import { baseInput, combatBrief, full, HUGE, roll, token } from './contextFixtures';

describe('the order of the blocks', () => {
  test('puts the stable prefix first with the summaries last in it, then the sheets, the scene, the turns and the other places', () => {
    const blocks = buildContext(baseInput(), HUGE);
    expect(blocks.map((b) => [b.kind, b.cacheable, b.content.split('\n')[0]])).toStrictEqual([
      ['rules', true, GM_INSTRUCTIONS.split('\n')[0]],
      ['rules', true, '# Table settings'],
      ['rules', true, '# Rules in play: D&D · SRD 5.2'],
      ['rules', true, '# Campaign dossier'],
      ['rules', true, '# Earlier sessions'],
      ['scene', false, '# Party'],
      ['scene', false, '# Current scene, as the party sees it'],
      ['turns', false, '# Recent turns, oldest first'],
      ['scene', false, '# The other places'],
    ]);
  });

  test('puts the background characters in a scene block right after the scene, and leaves it out when empty', () => {
    const ambient = '# Ambient characters\n- t1 "Guardia"';
    const blocks = buildContext({ ...baseInput(), ambient }, HUGE);
    const heads = blocks.map((b) => b.content.split('\n')[0]);
    const at = heads.indexOf('# Ambient characters');
    expect(heads[at - 1]).toBe('# Current scene, as the party sees it');
    expect(blocks[at]).toStrictEqual({ kind: 'scene', content: ambient, cacheable: false });
    for (const none of [undefined, '']) {
      const plain = buildContext({ ...baseInput(), ambient: none as string }, HUGE);
      expect(plain).toStrictEqual(buildContext(baseInput(), HUGE));
    }
  });
});

describe('the combat', () => {
  const heads = (blocks: ReturnType<typeof buildContext>) =>
    blocks.map((b) => b.content.split('\n')[0]);

  test('is a block of its own after the scene and the background characters, never cacheable', () => {
    const ambient = '# Ambient characters\n- t1 "Guardia"';
    const blocks = buildContext({ ...baseInput(), ambient, combat: combatBrief() }, HUGE);
    const at = heads(blocks).indexOf('# Combat');
    expect(heads(blocks).slice(at - 2, at + 2)).toStrictEqual([
      '# Current scene, as the party sees it',
      '# Ambient characters',
      '# Combat',
      '# Recent turns, oldest first',
    ]);
    expect(blocks[at]).toStrictEqual({
      kind: 'scene',
      content: renderCombat(combatBrief(), DEFAULT_TABLE_SETTINGS.distanceUnit),
      cacheable: false,
    });
  });

  test('that is not on, or who still fights in it, is told last of all when a foe that could fight is in sight, and only then', () => {
    const told = (over: Partial<BoardToken>, combat?: CombatBrief) =>
      buildContext(
        {
          ...baseInput(),
          ...(combat && { combat }),
          scene: {
            ...baseInput().scene,
            tokens: [
              token({}),
              ...[
                { id: 't-2', label: 'Orco' },
                { id: 't-3', label: 'Lobo' },
              ].map((one) =>
                token({ ...one, characterId: null, side: 'foe', hpCurrent: 5, ...over }),
              ),
            ],
          },
        },
        HUGE,
      ).slice(-1);
    expect(told({})).toStrictEqual([
      {
        kind: 'scene',
        content:
          '# No combat is running\nFoes on their feet that the party sees now, even if the recent turns told otherwise: "Orco" (t-2), "Lobo" (t-3).\nNobody has a turn and there is no initiative, whatever the recent turns told. Before anybody strikes a blow, call start_combat; never play an attack with request_roll, creature_roll or apply_damage.',
        cacheable: false,
      },
    ]);
    for (const over of [{ side: 'neutral' }, { hidden: true }, { hpCurrent: 0 }] as const) {
      expect(told(over)[0]?.content).not.toContain('No combat is running');
      expect(told(over, combatBrief())[0]?.kind).toBe('turns');
    }
    expect(told({}, combatBrief())).toStrictEqual([
      {
        kind: 'scene',
        content:
          '# The combat goes on\nFoes on their feet now, whatever the recent turns told of a fall: "Orco" (t-2), "Lobo" (t-3). Whoever strikes at one of them strikes at it, not at another.',
        cacheable: false,
      },
    ]);
  });
});

describe('who has got up since a fall the turns tell', () => {
  const standing = makeCharacter({ name: 'Milo' });
  const told = (over: Partial<ContextInput> = {}) =>
    buildContext(
      {
        ...baseInput(),
        turns: [
          { author: 'Máster', text: 'Milo cae desplomado, inconsciente.' },
          { author: 'Runa', text: 'Le doy agua.' },
        ],
        party: [
          { character: standing, tokenId: 't-1' },
          { character: { ...standing, name: 'Mokka' }, tokenId: null },
          { character: { ...standing, name: 'Runa' }, tokenId: 't-2' },
          {
            character: { ...standing, name: 'Palmira', hitPoints: { current: 0, temporary: 0 } },
            tokenId: 't-3',
          },
        ],
        scene: {
          ...baseInput().scene,
          tokens: [
            token({ conditions: ['poisoned'] }),
            token({ id: 't-2', conditions: ['prone', 'unconscious'] }),
          ],
        },
        ...over,
      },
      HUGE,
    ).at(-1);

  test('is told last, and neither who has no hit points left nor who lies unconscious is', () => {
    expect(told()).toStrictEqual({
      kind: 'scene',
      content:
        '# The party now\n"Milo", "Mokka": awake, on their feet and with hit points left. If the recent turns told one of them unconscious, dying or bleeding, that is over: they need no help, no stabilizing and no death saving throw, and they do what their players say.',
      cacheable: false,
    });
  });

  test('is not told in a combat, when the turns tell no fall nor when nobody has', () => {
    const fallen = { ...standing, hitPoints: { current: 0, temporary: 0 } };
    const { dossier, scene } = baseInput();
    expect(told({ combat: combatBrief() })?.kind).toBe('turns');
    for (const over of [
      { turns: [{ author: 'Máster', text: 'Milo sonríe.' }] },
      { party: [{ character: fallen, tokenId: 't-1' }] },
    ]) {
      expect(told(over)?.content).toBe(renderElsewhere(dossier, scene.mapId));
    }
  });
});

test('the notes of the session being played are told apart from the sessions before', () => {
  expect(
    renderSummaries([
      { session: 1, text: 'one' },
      { session: 2, text: 'two', playing: true },
    ])
      .split('\n')
      .slice(2),
  ).toStrictEqual([
    'Session 1: "one"',
    'Session 2, the one being played, until a while ago: "two"',
  ]);
});

describe('the budget', () => {
  const turnsOf = (blocks: ReturnType<typeof buildContext>): string | undefined =>
    blocks.find((b) => b.content.startsWith('# Recent turns'))?.content;
  const summariesOf = (blocks: ReturnType<typeof buildContext>): string | undefined =>
    blocks.find((b) => b.content.startsWith('# Earlier sessions'))?.content;

  const input = (): ContextInput => ({
    ...baseInput(),
    summaries: [
      { session: 1, text: 'one' },
      { session: 2, text: 'two' },
    ],
    turns: [
      { author: 'A', text: 'first' },
      { author: 'B', text: 'second' },
      { author: 'C', text: 'third' },
    ],
  });
  const turnsCost = (n: number): number => estimateTokens(renderTurns(input().turns.slice(3 - n)));
  const summariesCost = (n: number): number =>
    estimateTokens(renderSummaries(input().summaries.slice(2 - n)));
  const fixedCost = (): number =>
    buildContext(
      { ...input(), summaries: [], turns: [] },
      { turns: 0, summaries: 0, total: HUGE.total },
    ).reduce((sum, b) => sum + estimateTokens(b.content), 0);

  test('drops the oldest turns when they pass their own budget', () => {
    const exact = buildContext(input(), { ...HUGE, turns: turnsCost(2) });
    expect(turnsOf(exact)).toBe(renderTurns(input().turns.slice(1)));
    const under = buildContext(input(), { ...HUGE, turns: turnsCost(2) - 1 });
    expect(turnsOf(under)).toBe(renderTurns(input().turns.slice(2)));
  });

  test('keeps no turns block when not even the newest fits', () => {
    expect(turnsOf(buildContext(input(), { ...HUGE, turns: turnsCost(1) - 1 }))).toBeUndefined();
  });

  test('drops the oldest summaries when they pass their own budget', () => {
    const exact = buildContext(input(), { ...HUGE, summaries: summariesCost(2) });
    expect(summariesOf(exact)).toBe(renderSummaries(input().summaries));
    const under = buildContext(input(), { ...HUGE, summaries: summariesCost(2) - 1 });
    expect(summariesOf(under)).toBe(renderSummaries(input().summaries.slice(1)));
    expect(
      summariesOf(buildContext(input(), { ...HUGE, summaries: summariesCost(1) - 1 })),
    ).toBeUndefined();
  });

  test('counts the background characters among what is always sent whole', () => {
    const ambient = '# Ambient characters\n- t1 "Guardia"';
    const withAmbient = { ...input(), ambient };
    const all = fixedCost() + estimateTokens(ambient) + summariesCost(2) + turnsCost(3);
    expect(turnsOf(buildContext(withAmbient, { ...HUGE, total: all }))).toBe(
      renderTurns(input().turns),
    );
    expect(turnsOf(buildContext(withAmbient, { ...HUGE, total: all - 1 }))).toBe(
      renderTurns(input().turns.slice(1)),
    );
  });

  test('counts the combat among what is always sent whole', () => {
    const withCombat = { ...input(), combat: combatBrief() };
    const cost = estimateTokens(renderCombat(combatBrief(), DEFAULT_TABLE_SETTINGS.distanceUnit));
    const elsewhere = estimateTokens(renderElsewhere(input().dossier, undefined) as string);
    const all = fixedCost() - elsewhere + cost + summariesCost(2) + turnsCost(3);
    expect(turnsOf(buildContext(withCombat, { ...HUGE, total: all }))).toBe(
      renderTurns(input().turns),
    );
    expect(turnsOf(buildContext(withCombat, { ...HUGE, total: all - 1 }))).toBe(
      renderTurns(input().turns.slice(1)),
    );
  });

  test('keeps everything when the total is exactly enough, and drops the oldest turn one under', () => {
    const all = fixedCost() + summariesCost(2) + turnsCost(3);
    const exact = buildContext(input(), { ...HUGE, total: all });
    expect(turnsOf(exact)).toBe(renderTurns(input().turns));
    expect(summariesOf(exact)).toBe(renderSummaries(input().summaries));
    const under = buildContext(input(), { ...HUGE, total: all - 1 });
    expect(turnsOf(under)).toBe(renderTurns(input().turns.slice(1)));
    expect(summariesOf(under)).toBe(renderSummaries(input().summaries));
  });

  test('with no summaries, gives the turns all the room left', () => {
    const noSummaries = { ...input(), summaries: [] };
    const blocks = buildContext(noSummaries, { ...HUGE, total: fixedCost() + turnsCost(3) });
    expect(turnsOf(blocks)).toBe(renderTurns(input().turns));
  });

  test('drops all the turns before any summary', () => {
    const noTurns = fixedCost() + summariesCost(2);
    const blocks = buildContext(input(), { ...HUGE, total: noTurns });
    expect(turnsOf(blocks)).toBeUndefined();
    expect(summariesOf(blocks)).toBe(renderSummaries(input().summaries));
  });

  test('drops the oldest summaries only when the turns are gone', () => {
    const blocks = buildContext(input(), { ...HUGE, total: fixedCost() + summariesCost(1) });
    expect(turnsOf(blocks)).toBeUndefined();
    expect(summariesOf(blocks)).toBe(renderSummaries(input().summaries.slice(1)));
    const none = buildContext(input(), { ...HUGE, total: fixedCost() + summariesCost(1) - 1 });
    expect(summariesOf(none)).toBeUndefined();
  });

  test('never drops the fixed blocks, even with no budget at all', () => {
    const blocks = buildContext(input(), { turns: 0, summaries: 0, total: 0 });
    expect(blocks.map((b) => b.content)).toStrictEqual([
      GM_INSTRUCTIONS,
      `${renderTableSettings(input().table)}\n${renderReplyLength(input().table.replyLength)}`,
      renderRules(full),
      renderDossier(input().dossier as Dossier),
      renderParty(input().party, full, 'm'),
      `${renderScene(input().scene, full.monsters, 'm')}\n${renderCurrentPlace(input().dossier, undefined)}\n${WALKS_ARE_MOVES}`,
      renderElsewhere(input().dossier, undefined),
    ]);
  });
});

describe('the cacheable prefix', () => {
  const prefixOf = (blocks: ReturnType<typeof buildContext>): string =>
    JSON.stringify(blocks.filter((b) => b.cacheable));

  test('is byte-identical across two turns that differ only in the tail', () => {
    const before = baseInput();
    const after: ContextInput = {
      ...before,
      party: [
        { character: makeCharacter({ hitPoints: { current: 2, temporary: 0 } }), tokenId: 't-1' },
      ],
      scene: {
        ...before.scene,
        location: 'Crypt',
        tokens: [token({ x: 9 })],
        rolls: [roll({})],
      },
      turns: [...before.turns, { author: 'Aldara', text: 'I step in.' }],
    };
    expect(prefixOf(buildContext(after, HUGE))).toBe(prefixOf(buildContext(before, HUGE)));
    expect(buildContext(after, HUGE)).not.toStrictEqual(buildContext(before, HUGE));
  });

  test('is the same under a budget that leaves no room for the turns', () => {
    const noTurns = { ...HUGE, turns: 0 };
    expect(prefixOf(buildContext(baseInput(), noTurns))).toBe(
      prefixOf(buildContext(baseInput(), HUGE)),
    );
  });
});

describe('the objects of the scene', () => {
  const furnished = (): ContextInput => {
    const base = baseInput();
    return {
      ...base,
      summaries: [],
      scene: {
        ...base.scene,
        props: [{ id: 'p-1', propId: 'sarcophagus', x: 4, y: 3, rotation: 0 }],
      },
    };
  };
  const sceneOf = (blocks: ReturnType<typeof buildContext>) =>
    blocks.find((b) => b.content.startsWith('# Current scene'))?.content;
  const total = (input: ContextInput) =>
    buildContext(input, { ...HUGE, turns: 0 }).reduce(
      (sum, b) => sum + estimateTokens(b.content),
      0,
    );

  test('are in the scene while the blocks that are always sent fit the context', () => {
    const input = furnished();
    expect(sceneOf(buildContext(input, { ...HUGE, total: total(input) }))).toContain(
      'Objects in sight',
    );
  });

  test('are the first thing left out when those blocks no longer fit, before any turn is dropped', () => {
    const input = furnished();
    const blocks = buildContext(input, { ...HUGE, total: total(input) - 1 });
    expect(sceneOf(blocks)).not.toContain('Objects in sight');
    expect(sceneOf(blocks)).toBe(
      `${renderScene({ ...input.scene, props: [] }, full.monsters, 'm')}\n${renderCurrentPlace(input.dossier, input.scene.mapId)}\n${WALKS_ARE_MOVES}`,
    );
  });

  test('come with an instruction to use only the objects that are listed, for cover and to block the way', () => {
    expect(GM_INSTRUCTIONS).toContain('Narrate only objects that are listed');
    expect(GM_INSTRUCTIONS).toContain('a creature may take cover behind one that gives cover');
    expect(GM_INSTRUCTIONS).toContain('nobody walks through one that blocks movement');
    expect(GM_INSTRUCTIONS).toContain('Do not invent furniture the list does not have');
  });
});

describe('the spells that are kept up', () => {
  const told = (...kept: (string | undefined)[]) => toldWith({}, ...kept);
  const toldWith = (scene: Partial<ContextInput['scene']>, ...kept: (string | undefined)[]) =>
    buildContext(
      {
        ...baseInput(),
        scene: { ...baseInput().scene, ...scene },
        combat: combatBrief(),
        party: kept.map((spellId, index) => ({
          character: makeCharacter({ name: `Mago ${index}` }),
          tokenId: `mage-${index}`,
          concentration: spellId === undefined ? undefined : { spellId, level: 4 },
        })),
      },
      HUGE,
    )
      .map(({ content }) => content)
      .filter((content) => content.startsWith('# Spells in force now'));

  test('are told after the turns, in a combat too, with who keeps up each', () => {
    const [spells] = told('web', undefined, 'wall-of-fire');
    expect(spells).toContain(
      '\n"Mago 0" keeps up web, "Mago 2" keeps up wall-of-fire. In a combat',
    );
    expect(spells).toContain('has ended.');
  });

  test('are told apart when the server plays them, by who keeps up each', () => {
    const kept = [
      { casterId: 'mage-0', name: 'Muro de fuego', when: 'end' },
      { casterId: 'gone', name: 'Rayo de luna', when: 'start' },
    ] as const;
    const tokens = [boardToken({ id: 'mage-0', label: 'Mago' })];
    const [both] = toldWith({ kept, tokens }, 'wall-of-fire', 'web');
    expect(both?.split('\n')).toStrictEqual([
      '# Spells in force now',
      expect.stringMatching(
        /^The server plays these by itself.*: "Muro de fuego" of "Mago", as each turn ends; "Rayo de luna" of "gone", as each turn begins\. Never play that again/,
      ),
      expect.stringMatching(/^"Mago 1" keeps up web\. In a combat/),
      expect.stringMatching(/has ended\.$/),
    ]);
    const [served] = toldWith({ kept, tokens }, 'wall-of-fire');
    expect(served?.split('\n')).toHaveLength(3);
    expect(told('web')[0]?.split('\n')).toHaveLength(3);
    const [oneOfEach] = toldWith({ kept: [kept[0]], tokens }, 'wall-of-fire', 'web');
    expect(oneOfEach?.split('\n')).toHaveLength(4);
  });

  test('say on whom a curse is, that goes with the hits of its caster', () => {
    const tokens = [
      boardToken({ id: 'mage-0', label: 'Mago' }),
      boardToken({ id: 'orc', label: 'Orco' }),
    ];
    const kept = [
      { casterId: 'mage-0', name: 'Maleficio', when: 'hit', targetIds: ['orc', 'gone'] },
    ] as const;
    expect(toldWith({ kept, tokens }, 'hex')[0]).toContain(
      ': "Maleficio" of "Mago", with each hit of its caster on "Orco", "gone". Never play',
    );
  });

  test('are not told when there are none', () => {
    expect(told(undefined)).toStrictEqual([]);
  });
});
