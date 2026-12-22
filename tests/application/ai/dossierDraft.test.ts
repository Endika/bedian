import { describe, expect, test } from 'vitest';
import { draftDossier } from '../../../src/application/ai/dossierDraft';
import { buildDossierPrompt, buildRetryPrompt } from '../../../src/application/ai/dossierPrompt';
import type { Dossier } from '../../../src/domain/campaign/dossier/Dossier';
import { asJson, id } from '../../domain/campaign/dossier/dossierFixtures';
import { createScriptedTextModel, type TextStep } from '../../fakes/scriptedTextModel';
import { asText, draft, INPUT } from './dossierFixtures';

function setup(script: readonly TextStep[]) {
  const model = createScriptedTextModel(script);
  let made = 0;
  const run = () =>
    draftDossier(
      {
        model,
        newId: () => {
          made += 1;
          return `00000000-0000-4000-8000-${String(made).padStart(12, '0')}`;
        },
      },
      INPUT,
    );
  return { model, run };
}

const withFoes = (foes: string, extra: Partial<Dossier['encounters'][number]> = {}) =>
  asText({
    ...draft(),
    encounters: [{ ...draft().encounters[0], foes, ...extra }],
  });

describe('a draft that is valid the first time', () => {
  test('is returned as it is, after one call with the prompt of the request', async () => {
    const { model, run } = setup([asText(draft())]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
    expect(model.requests).toStrictEqual([buildDossierPrompt(INPUT)]);
  });

  test('is read from the whole text when that is JSON', async () => {
    const { run } = setup([`  \n${asText(draft())}\n  `]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
  });

  test('is not dug out of a list when the whole text is JSON', async () => {
    const { model, run } = setup([`[${asText(draft())}]`, asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- the answer: not_an_object');
  });

  test('may come inside a code fence and a sentence', async () => {
    const { run } = setup([`Aquí tienes:\n\`\`\`json\n${asText(draft())}\n\`\`\`\nSuerte.`]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
  });

  test('allows an encounter without creatures', async () => {
    const { run } = setup([withFoes('')]);
    expect((await run()).ok).toBe(true);
  });

  test('allows counts from 1 to 99 and names with spaces', async () => {
    for (const foes of ['1 × Rata', '9 × Rata', '10 × Rata', '99 × Rana gigante; 2 × Cocodrilo']) {
      const { run } = setup([withFoes(foes)]);
      expect((await run()).ok, foes).toBe(true);
    }
  });
});

describe('the links', () => {
  test('a draft without them reads with none, and one that has them keeps them', async () => {
    const json = asJson(draft());
    const strip = (name: string, ...fields: string[]) =>
      (json[name] as Record<string, unknown>[]).map((item) =>
        Object.fromEntries(Object.entries(item).filter(([key]) => !fields.includes(key))),
      );
    const bare = {
      ...json,
      scenes: strip('scenes', 'placeIds', 'npcIds', 'treasureIds'),
      places: strip('places', 'mapId'),
      encounters: strip('encounters', 'placeId', 'foeList'),
    };
    expect(await setup([asText(bare)]).run()).toStrictEqual({ ok: true, dossier: draft() });

    const place = draft().places[0]!.id;
    const linked = {
      ...json,
      encounters: [{ ...(json.encounters as object[])[0], placeId: place }],
      scenes: [{ ...(json.scenes as object[])[0], placeIds: [place] }],
    };
    const result = await setup([asText(linked)]).run();
    const dossier = (result as { dossier: Dossier }).dossier;
    expect(dossier.encounters[0]?.placeId).toBe(place);
    expect(dossier.scenes[0]?.placeIds).toStrictEqual([place]);
  });
});

describe('the place of an encounter', () => {
  const placed = async (places: unknown[], placeId: unknown) => {
    const json = asJson(draft());
    const [encounter] = json.encounters as object[];
    const [place] = json.places as object[];
    const result = await setup([
      asText({
        ...json,
        places: places.map((placeName, n) => ({ ...place, id: placeName, name: `Lugar ${n}` })),
        encounters: [{ ...encounter, placeId }],
      }),
    ]).run();
    const { dossier } = result as { dossier: Dossier };
    return dossier.places.findIndex((item) => item.id === dossier.encounters[0]!.placeId);
  };

  test('is the place it names, whatever ids the server gives', async () => {
    expect(await placed(['p1', 'p2', 'p3'], 'p2')).toBe(1);
  });

  test.each([['p9'], [''], [null], [undefined], [7]])('is none when it names %j', async (name) => {
    expect(await placed(['p1', 'p2'], name)).toBe(-1);
  });

  test('is none when neither the place nor the encounter says an id', async () => {
    expect(await placed([undefined], undefined)).toBe(-1);
    expect(await placed([null], null)).toBe(-1);
  });

  test('is only one of the places: the id of another item is not one', async () => {
    expect(await placed(['p1'], id(1))).toBe(-1);
  });

  test('is the place even when a person has the same id', async () => {
    expect(await placed(['p1', id(3)], id(3))).toBe(1);
  });
});

describe('who and what appears in a scene, and where', () => {
  const LISTS = [
    ['placeIds', 'places'],
    ['npcIds', 'npcs'],
    ['treasureIds', 'treasures'],
  ] as const;

  const listed = async (lists: Record<string, unknown>) => {
    const json = asJson(draft());
    const three = (section: string, letter: string) =>
      [1, 2, 3].map((n) => ({ ...(json[section] as object[])[0], id: `${letter}${n}` }));
    const [scene] = json.scenes as object[];
    const result = await setup([
      asText({
        ...json,
        places: three('places', 'p'),
        npcs: three('npcs', 'n'),
        treasures: three('treasures', 't'),
        scenes: [{ ...scene, id: 's1', ...lists }],
      }),
    ]).run();
    const { dossier } = result as { dossier: Dossier };
    return Object.fromEntries(
      LISTS.map(([field, section]) => [
        field,
        dossier.scenes[0]![field].map((linked) =>
          dossier[section].findIndex((item) => item.id === linked),
        ),
      ]),
    );
  };

  test('are the items it names, in its order, whatever ids the server gives', async () => {
    expect(
      await listed({ placeIds: ['p2'], npcIds: ['n3', 'n1'], treasureIds: ['t1', 't2'] }),
    ).toStrictEqual({ placeIds: [1], npcIds: [2, 0], treasureIds: [0, 1] });
  });

  test('leave out what is of nothing in that section and what is said twice', async () => {
    expect(
      await listed({ placeIds: ['n1', 'p9', 7], npcIds: ['n2', 'n2'], treasureIds: ['s1'] }),
    ).toStrictEqual({ placeIds: [], npcIds: [1], treasureIds: [] });
  });

  test('are none when what comes is not a list', async () => {
    expect(await listed({ placeIds: 'p1', npcIds: null, treasureIds: undefined })).toStrictEqual({
      placeIds: [],
      npcIds: [],
      treasureIds: [],
    });
  });

  test('do not hide a whole section that is missing', async () => {
    const { npcs: _gone, ...json } = asJson(draft());
    const { model, run } = setup([asText(json), asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- npcs: not_a_list');
  });
});

describe('the ids', () => {
  test('are made again when they are not UUIDs, are missing or repeat one, in every section', async () => {
    const json = asJson(draft());
    const items = (name: string) => json[name] as Record<string, unknown>[];
    items('scenes')[0] = { ...items('scenes')[0], id: 's1' };
    items('places')[0] = { ...items('places')[0], id: undefined };
    items('npcs')[0] = { ...items('npcs')[0], id: id(1) };
    items('treasures')[0] = { ...items('treasures')[0], id: id(1) };
    items('secrets')[0] = { ...items('secrets')[0], id: id(6).toUpperCase() };
    const { run } = setup([asText(json)]);
    const result = await run();
    expect(result.ok).toBe(true);
    const dossier = (result as { dossier: Dossier }).dossier;
    expect(dossier.scenes[0]?.id).toBe('00000000-0000-4000-8000-000000000001');
    expect(dossier.places[0]?.id).toBe('00000000-0000-4000-8000-000000000002');
    expect(dossier.npcs[0]?.id).toBe(id(1));
    expect(dossier.treasures[0]?.id).toBe('00000000-0000-4000-8000-000000000003');
    expect(dossier.secrets[0]?.id).toBe('00000000-0000-4000-8000-000000000004');
    expect(dossier.encounters.map((e) => e.id)).toStrictEqual(draft().encounters.map((e) => e.id));
  });

  test('are left alone for an item that is null, which is refused as not an object', async () => {
    const json = asJson(draft());
    json.scenes = [null];
    const { model, run } = setup([asText(json), asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- scenes[0]: not_an_object');
  });

  test('stay where they are in a draft that is refused, so the retry names the real problem', async () => {
    const json = asJson(draft());
    json.scenes = ['no es un objeto'];
    const { model, run } = setup([asText(json), asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- scenes[0]: not_an_object');
  });
});

describe('a draft that is refused', () => {
  test('is asked for again once, with the prompt, the first problem and the answer', async () => {
    const wrong = asJson(draft());
    wrong.title = '';
    wrong.hook = 3;
    const { model, run } = setup([asText(wrong), asText(draft())]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]).toStrictEqual(
      buildRetryPrompt(buildDossierPrompt(INPUT), asText(wrong), [
        { path: 'title', reason: 'too_short' },
      ]),
    );
  });

  test('is invalid_draft when the second one is refused too, and no third call is made', async () => {
    const { model, run } = setup([asText({}), 'nada', asText(draft())]);
    expect(await run()).toStrictEqual({ ok: false, error: 'invalid_draft' });
    expect(model.requests).toHaveLength(2);
  });

  test('says there is no JSON in an answer that has none', async () => {
    const { model, run } = setup(['No puedo hacerlo.', asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- the answer: not_an_object');
    expect(model.requests[1]?.user).toContain('"No puedo hacerlo."');
  });

  test('says there is no JSON in an answer that is cut short', async () => {
    const { model, run } = setup(['{"title": "La mina", "premise": "Una', asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- the answer: not_an_object');
  });

  test('is refused for a list that is missing, as the limits say', async () => {
    const json = asJson(draft());
    delete json.npcs;
    const { model, run } = setup([asText(json), asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- npcs: not_a_list');
  });

  test('is refused for a text over its limit', async () => {
    const { model, run } = setup([asText({ ...draft(), title: 'x'.repeat(81) }), asText(draft())]);
    await run();
    expect(model.requests[1]?.user).toContain('- title: too_long');
  });
});

describe('the creatures', () => {
  test('that are not in the compendium are an error, said one by one with where they are', async () => {
    const two = asText({
      ...draft(),
      encounters: [
        { ...draft().encounters[0], foes: '3 × Rana gigante; 2 × Araña lobo' },
        { ...draft().encounters[1], foes: '1 × Dragón rojo' },
      ],
    });
    const { model, run } = setup([two, asText(draft())]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
    const retry = model.requests[1]?.user ?? '';
    expect(retry).toContain('- encounters[0].foes: not_a_listed_creature "2 × Araña lobo"');
    expect(retry).toContain('- encounters[1].foes: not_a_listed_creature "1 × Dragón rojo"');
    expect(retry).not.toContain('"3 × Rana gigante"');
  });

  test('are only those the party is offered: a creature above its challenge is an error', async () => {
    const { model, run } = setup([withFoes('1 × Dragón negro adulto'), asText(draft())]);
    expect(await run()).toStrictEqual({ ok: true, dossier: draft() });
    expect(model.requests[1]?.user).toContain(
      '- encounters[0].foes: not_a_listed_creature "1 × Dragón negro adulto"',
    );
  });

  test('may be the strongest the party is offered', async () => {
    const { run } = setup([withFoes('1 × Ogro')]);
    expect((await run()).ok).toBe(true);
  });

  test('count as errors when the name is in English or in another case', async () => {
    for (const foes of ['2 × Giant Frog', '2 × rata']) {
      const { model, run } = setup([withFoes(foes), 'x']);
      expect(await run(), foes).toStrictEqual({ ok: false, error: 'invalid_draft' });
      expect(model.requests[1]?.user, foes).toContain(`"${foes}"`);
    }
  });

  test('count as errors when the format is not "N × Name"', async () => {
    const bad = [
      'Rata',
      '2 x Rata',
      '2 × ',
      '2 ×  Rata',
      '0 × Rata',
      '100 × Rata',
      '02 × Rata',
      '2 × Rata;',
      '2 × Rata; ',
      '2 × Rata, 1 × Lobo',
      '2 × Rata;1 × Lobo',
      'x2 × Rata',
      '2 × Rata\nmás',
    ];
    for (const foes of bad) {
      const { run } = setup([withFoes(foes), 'x']);
      expect(await run(), foes).toStrictEqual({ ok: false, error: 'invalid_draft' });
    }
  });
});

describe('when the model fails', () => {
  test.each(['unavailable', 'out_of_budget', 'invalid_reply', 'timeout'] as const)(
    'at the first call the answer is %s and there is no retry',
    async (error) => {
      const { model, run } = setup([{ error }, asText(draft())]);
      expect(await run()).toStrictEqual({ ok: false, error });
      expect(model.requests).toHaveLength(1);
    },
  );

  test('at the retry the answer is its error, not invalid_draft', async () => {
    const { run } = setup([asText({}), { error: 'out_of_budget' }]);
    expect(await run()).toStrictEqual({ ok: false, error: 'out_of_budget' });
  });

  test.each(['daily', 'monthly'] as const)(
    'the %s spend cap is said at the first call',
    async (scope) => {
      const { run } = setup([{ error: 'out_of_budget', scope }]);
      expect(await run()).toStrictEqual({ ok: false, error: 'out_of_budget', scope });
    },
  );

  test('the spend cap is said at the retry too', async () => {
    const { run } = setup([asText({}), { error: 'out_of_budget', scope: 'monthly' }]);
    expect(await run()).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'monthly' });
  });
});
