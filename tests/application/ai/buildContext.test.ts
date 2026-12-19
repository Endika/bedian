import { describe, expect, test } from 'vitest';
import { buildContext, type ContextInput } from '../../../src/application/ai/buildContext';
import { GM_INSTRUCTIONS } from '../../../src/application/ai/gmInstructions';
import { renderCombat } from '../../../src/application/ai/renderCombat';
import {
  DOSSIER_UNREADABLE,
  renderCurrentPlace,
  renderDossier,
  renderParty,
  renderReplyLength,
  renderRules,
  renderScene,
  renderSummaries,
  renderTableSettings,
  renderTurns,
} from '../../../src/application/ai/renderContext';
import { estimateTokens } from '../../../src/application/ai/tokenEstimate';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { id, makeDossier, makeLinkedDossier } from '../../domain/campaign/dossier/dossierFixtures';
import { makeCharacter } from '../../domain/character/characterFixtures';
import { baseInput, combatBrief, full, HUGE, roll, token } from './contextFixtures';

describe('the order of the blocks', () => {
  test('puts the stable prefix first with the summaries last in it, then the sheets, then the scene and turns', () => {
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
    ]);
  });

  test('holds exactly the rendered texts', () => {
    const input = baseInput();
    expect(buildContext(input, HUGE).map((b) => b.content)).toStrictEqual([
      GM_INSTRUCTIONS,
      `${renderTableSettings(input.table)}\n${renderReplyLength(input.table.replyLength)}`,
      renderRules(full),
      renderDossier(input.dossier as Dossier),
      renderSummaries(input.summaries),
      renderParty(input.party, full, input.table.distanceUnit),
      `${renderScene(input.scene, full.monsters, input.table.distanceUnit)}\n${renderCurrentPlace(input.dossier, input.scene.mapId)}`,
      renderTurns(input.turns),
    ]);
  });

  test('tells in the scene which place of the dossier the board is, and nothing when it cannot tell', () => {
    const sceneOf = (input: ContextInput) =>
      buildContext(input, HUGE).find((b) => b.content.startsWith('# Current scene'))?.content;
    const input = baseInput();
    const linked = makeLinkedDossier();
    expect(
      sceneOf({ ...input, dossier: linked, scene: { ...input.scene, mapId: id(90) } }),
    ).toContain(`\nPlace of the dossier the party is in: "El pozo" (id ${id(2)})`);
    expect(sceneOf({ ...input, dossier: null })).not.toContain('Place of the dossier');
    expect(sceneOf({ ...input, dossier: 'unreadable' })).not.toContain('Place of the dossier');
  });

  test('says in the cached prefix that the dossier is unreadable, and nothing else of it', () => {
    const blocks = buildContext({ ...baseInput(), dossier: 'unreadable' }, HUGE);
    const dossier = blocks.filter((b) => b.content.includes('Campaign dossier'));
    expect(dossier).toStrictEqual([
      { kind: 'rules', content: 'Campaign dossier: unreadable, ignored.', cacheable: true },
    ]);
    expect(blocks.map((b) => b.content).indexOf(DOSSIER_UNREADABLE)).toBe(3);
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

  test('leaves out the dossier, the summaries and the turns when there are none', () => {
    const blocks = buildContext({ ...baseInput(), dossier: null, summaries: [], turns: [] }, HUGE);
    expect(blocks.map((b) => b.content.split('\n')[0])).toStrictEqual([
      GM_INSTRUCTIONS.split('\n')[0],
      '# Table settings',
      '# Rules in play: D&D · SRD 5.2',
      '# Party',
      '# Current scene, as the party sees it',
    ]);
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

  test('is written in the unit of the table', () => {
    const [goblin] = combatBrief().creatures;
    const input = {
      ...baseInput(),
      combat: combatBrief({
        creatures: [
          {
            ...(goblin as NonNullable<typeof goblin>),
            sees: [{ tokenId: 'a1', name: 'Aldara', feet: 10 }],
          },
        ],
      }),
    };
    const metres = buildContext({ ...input, table: { ...input.table, distanceUnit: 'm' } }, HUGE);
    expect(metres.find((b) => b.content.startsWith('# Combat'))?.content).toContain('3 m');
    const feet = buildContext({ ...input, table: { ...input.table, distanceUnit: 'ft' } }, HUGE);
    expect(feet.find((b) => b.content.startsWith('# Combat'))?.content).toContain('10 ft');
  });

  test('leaves the context exactly as it was when there is no combat', () => {
    const plain = buildContext(baseInput(), HUGE);
    expect(buildContext({ ...baseInput(), combat: null }, HUGE)).toStrictEqual(plain);
    expect(heads(plain)).not.toContain('# Combat');
  });

  test('does not touch the cached prefix', () => {
    const prefixOf = (blocks: ReturnType<typeof buildContext>) =>
      JSON.stringify(blocks.filter((b) => b.cacheable));
    expect(prefixOf(buildContext({ ...baseInput(), combat: combatBrief() }, HUGE))).toBe(
      prefixOf(buildContext(baseInput(), HUGE)),
    );
  });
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
    const all = fixedCost() + cost + summariesCost(2) + turnsCost(3);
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
      `${renderScene(input().scene, full.monsters, 'm')}\n${renderCurrentPlace(input().dossier, undefined)}`,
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

  test('changes when a summary does, and not when the summaries stay as they were', () => {
    const before = baseInput();
    const more = { ...before, summaries: [...before.summaries, { session: 2, text: 'More.' }] };
    const edited = { ...before, summaries: [{ session: 1, text: 'They fled.' }] };
    expect(prefixOf(buildContext(more, HUGE))).not.toBe(prefixOf(buildContext(before, HUGE)));
    expect(prefixOf(buildContext(edited, HUGE))).not.toBe(prefixOf(buildContext(before, HUGE)));
    expect(prefixOf(buildContext({ ...before, summaries: [...before.summaries] }, HUGE))).toBe(
      prefixOf(buildContext(before, HUGE)),
    );
  });

  test('changes when the dossier does', () => {
    const other = { ...baseInput(), dossier: makeDossier({ title: 'Else' }) };
    expect(prefixOf(buildContext(other, HUGE))).not.toBe(prefixOf(buildContext(baseInput(), HUGE)));
  });

  test('changes when the table settings do', () => {
    const other = {
      ...baseInput(),
      table: { ...DEFAULT_TABLE_SETTINGS, playMode: 'heroe' as const },
    };
    expect(prefixOf(buildContext(other, HUGE))).not.toBe(prefixOf(buildContext(baseInput(), HUGE)));
  });

  test('changes when the reply length does', () => {
    const other = {
      ...baseInput(),
      table: { ...DEFAULT_TABLE_SETTINGS, replyLength: 'detallado' as const },
    };
    expect(prefixOf(buildContext(other, HUGE))).not.toBe(prefixOf(buildContext(baseInput(), HUGE)));
  });

  test('is the same for the same input every time', () => {
    expect(buildContext(baseInput(), HUGE)).toStrictEqual(buildContext(baseInput(), HUGE));
  });

  test('marks only the instructions, the table settings, the rules, the dossier and the summaries as cacheable', () => {
    expect(buildContext(baseInput(), HUGE).map((b) => b.cacheable)).toStrictEqual([
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
    ]);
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
      `${renderScene({ ...input.scene, props: [] }, full.monsters, 'm')}\n${renderCurrentPlace(input.dossier, input.scene.mapId)}`,
    );
  });

  test('come with an instruction to use only the objects that are listed, for cover and to block the way', () => {
    expect(GM_INSTRUCTIONS).toContain('Narrate only objects that are listed');
    expect(GM_INSTRUCTIONS).toContain('a creature may take cover behind one that gives cover');
    expect(GM_INSTRUCTIONS).toContain('nobody walks through one that blocks movement');
    expect(GM_INSTRUCTIONS).toContain('Do not invent furniture the list does not have');
  });

  test('are kept when the room is enough for them and for the turns that fit', () => {
    const input = furnished();
    const blocks = buildContext(input, { ...HUGE, total: total(input) + 1 });
    expect(sceneOf(blocks)).toBe(
      `${renderScene(input.scene, full.monsters, 'm')}\n${renderCurrentPlace(input.dossier, input.scene.mapId)}`,
    );
  });
});
