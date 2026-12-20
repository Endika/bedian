import { describe, expect, test } from 'vitest';
import { buildRetryPrompt } from '../../../src/application/ai/dossierPrompt';
import { draftMap } from '../../../src/application/ai/mapDraft';
import { buildMapPrompt } from '../../../src/application/ai/mapPrompt';
import { buildMapFromPlan } from '../../../src/application/board/generated/buildMap';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { PLAN, RAW_PLAN, rawWith } from '../../domain/board/plan/planFixtures';
import { createScriptedTextModel, type TextStep } from '../../fakes/scriptedTextModel';

const INPUT = { request: 'Una cripta bajo el pantano.', tableSettings: DEFAULT_TABLE_SETTINGS };
const text = (value: unknown) => JSON.stringify(value);
const sequence = () => {
  let next = 0;
  return () => `id-${++next}`;
};
const expected = () => ({ name: PLAN.name, map: buildMapFromPlan(PLAN, sequence()) });

function setup(script: readonly TextStep[], secrets?: boolean) {
  const model = createScriptedTextModel(script);
  return {
    model,
    run: () =>
      draftMap({ model, newId: sequence() }, secrets === undefined ? INPUT : { ...INPUT, secrets }),
  };
}

const OVERLAPPING = rawWith({
  rooms: [
    { id: 'r1', name: 'A', x: 0, y: 0, width: 4, height: 4 },
    { id: 'r2', name: 'B', x: 2, y: 2, width: 4, height: 4 },
  ],
  doors: [],
  lights: [],
});

describe('a plan that is valid the first time', () => {
  test('is drawn, after one call with the prompt of the request', async () => {
    const { model, run } = setup([text(RAW_PLAN)]);
    expect(await run()).toStrictEqual({ ok: true, map: expected() });
    expect(model.requests).toStrictEqual([buildMapPrompt(INPUT)]);
  });

  test('may come inside a code fence and a sentence', async () => {
    const { run } = setup([`Aquí tienes:\n\`\`\`json\n${text(RAW_PLAN)}\n\`\`\`\nSuerte.`]);
    expect(await run()).toStrictEqual({ ok: true, map: expected() });
  });

  test('has the ids of its zones and lights made by the code, whatever the model wrote', async () => {
    const { run } = setup([text({ ...RAW_PLAN, id: 'otro' })]);
    const result = await run();
    expect(result.ok && result.map.map.zones.map((zone) => zone.id)).toStrictEqual([
      'id-1',
      'id-2',
      'id-3',
    ]);
  });
});

describe('a plan with materials', () => {
  const raw = () =>
    rawWith({
      rooms: [
        { id: 'r1', name: 'Entrada', x: 0, y: 0, width: 4, height: 3, material: 'wood' },
        { id: 'r2', name: 'Cueva del oso', x: 4, y: 0, width: 4, height: 3 },
      ],
      doors: [{ from: 'r1', to: 'r2' }],
      lights: [],
    });

  test('paints the floor of each room, with the one written or the one guessed from the name', async () => {
    const { run } = setup([text(raw())]);
    const result = await run();
    expect(result.ok).toBe(true);
    const map = result.ok ? result.map.map : null;
    expect(map?.floor.filter((material) => material === 'wood')).toHaveLength(12);
    expect(map?.floor.filter((material) => material === 'cave')).toHaveLength(12);
    expect(map?.floor.filter((material) => material === null)).toHaveLength(
      (map?.floor.length ?? 0) - 24,
    );
  });

  test('is not refused, nor asked again, because of a material it does not know', async () => {
    const odd = rawWith({
      rooms: [{ id: 'r1', name: 'Entrada', x: 0, y: 0, width: 4, height: 3, material: 'platino' }],
      doors: [],
      lights: [],
    });
    const { model, run } = setup([text(odd)]);
    const result = await run();
    expect(result.ok).toBe(true);
    expect(model.requests).toHaveLength(1);
  });
});

describe('a plan with props', () => {
  const furnished = (props: unknown) => rawWith({ props });

  test('is drawn with the props, each in a room, and the ids made by the code', async () => {
    const { run } = setup([
      text(furnished([{ room: 'r3', prop: 'sarcophagus', count: 2, place: 'row' }])),
    ]);
    const result = await run();
    expect(result.ok && result.map.map.props?.map((prop) => prop.propId)).toStrictEqual([
      'sarcophagus',
      'sarcophagus',
    ]);
  });

  test('is not refused, nor asked again, because of a prop that is not in the catalogue', async () => {
    const { model, run } = setup([
      text(
        furnished([
          { room: 'r3', prop: 'spaceship', count: 1, place: 'center' },
          { room: 'r3', prop: 'altar', count: 1, place: 'wall' },
        ]),
      ),
    ]);
    const result = await run();
    expect(result.ok && result.map.map.props?.map((prop) => prop.propId)).toStrictEqual(['altar']);
    expect(model.requests).toHaveLength(1);
  });

  test('is asked for again when a prop names a room that is not there', async () => {
    const { model, run } = setup([
      text(furnished([{ room: 'nowhere', prop: 'altar', count: 1, place: 'wall' }])),
      text(RAW_PLAN),
    ]);
    expect((await run()).ok).toBe(true);
    expect(model.requests).toHaveLength(2);
  });
});

describe('a plan with traps and secrets', () => {
  const raw = () =>
    rawWith({
      rooms: [
        { id: 'r1', name: 'Entrada', x: 0, y: 0, width: 4, height: 3 },
        { id: 'r2', name: 'Sala', x: 4, y: 0, width: 4, height: 3 },
        { id: 'r3', name: 'Cripta', x: 0, y: 3, width: 8, height: 3 },
      ],
      doors: [
        { from: 'r1', to: 'r2' },
        { from: 'r1', to: 'r3' },
        { from: 'r2', to: 'r3', secret: true },
      ],
      lights: [],
      secrets: [{ room: 'r2', kind: 'trap', trap: 'falling-net', text: 'Un hilo', dc: 12 }],
    });
  const kinds = (result: Awaited<ReturnType<ReturnType<typeof setup>['run']>>) =>
    result.ok ? result.map.map.zones.map((zone) => zone.kind).sort() : null;

  test('is drawn with them, after one call with the prompt that asks for them', async () => {
    const { model, run } = setup([text(raw())], true);
    expect(kinds(await run())).toStrictEqual(['area', 'area', 'area', 'secret', 'trap']);
    expect(model.requests).toStrictEqual([buildMapPrompt({ ...INPUT, secrets: true })]);
  });

  test.each([undefined, false])(
    'is drawn without any when they were not asked for (%s)',
    async (asked) => {
      const { model, run } = setup([text(raw())], asked);
      const result = await run();
      expect(kinds(result)).toStrictEqual(['area', 'area', 'area']);
      expect(
        result.ok && result.map.map.edges.horizontal.some((edge) => edge.kind === 'secretDoor'),
      ).toBe(false);
      expect(model.requests).toStrictEqual([buildMapPrompt(INPUT)]);
    },
  );

  test('is asked for again, as any plan, when a secret names a room that is not there', async () => {
    const wrong = { ...raw(), secrets: [{ room: 'zz', kind: 'secret', text: 'x', dc: 10 }] };
    const { model, run } = setup([text(wrong), text(raw())], true);
    expect(kinds(await run())).toContain('trap');
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]?.system).toBe(buildMapPrompt({ ...INPUT, secrets: true }).system);
  });

  test('is asked for again when a room can only be reached through a secret door', async () => {
    const only = {
      ...raw(),
      doors: [
        { from: 'r1', to: 'r2' },
        { from: 'r2', to: 'r3', secret: true },
      ],
    };
    const { model, run } = setup([text(only), text(raw())], true);
    expect((await run()).ok).toBe(true);
    expect(model.requests).toHaveLength(2);
  });

  test('is not refused, nor asked again, because of a trap that is not in the catalogue', async () => {
    const odd = {
      ...raw(),
      secrets: [{ room: 'r2', kind: 'trap', trap: 'pit', text: 'x', dc: 10 }],
    };
    const { model, run } = setup([text(odd)], true);
    expect(kinds(await run())).toStrictEqual(['area', 'area', 'area', 'secret']);
    expect(model.requests).toHaveLength(1);
  });
});

describe('a plan that is refused', () => {
  test('is asked for again once, with the prompt, what was wrong and the answer', async () => {
    const { model, run } = setup([text(OVERLAPPING), text(RAW_PLAN)]);
    expect(await run()).toStrictEqual({ ok: true, map: expected() });
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]).toStrictEqual(
      buildRetryPrompt(buildMapPrompt(INPUT), text(OVERLAPPING), [
        { path: 'rooms[1]', reason: 'overlaps_a_room', detail: 'r1' },
        { path: 'rooms[1]', reason: 'not_reachable_through_doors', detail: 'r2' },
      ]),
    );
  });

  test('is asked for again when the answer is not even JSON', async () => {
    const { model, run } = setup(['no sé dibujarlo', text(RAW_PLAN)]);
    expect(await run()).toStrictEqual({ ok: true, map: expected() });
    expect(model.requests[1]?.user).toContain('- the answer: expected_an_object');
  });

  test('is invalid_draft when the second one is refused too, and no third call is made', async () => {
    const { model, run } = setup([text(OVERLAPPING), text(OVERLAPPING), text(RAW_PLAN)]);
    expect(await run()).toStrictEqual({ ok: false, error: 'invalid_draft' });
    expect(model.requests).toHaveLength(2);
  });
});

describe('an error of the model', () => {
  test.each(['unavailable', 'timeout', 'invalid_reply'] as const)(
    '%s is not asked for again',
    async (error) => {
      const { model, run } = setup([{ error }, text(RAW_PLAN)]);
      expect(await run()).toStrictEqual({ ok: false, error });
      expect(model.requests).toHaveLength(1);
    },
  );

  test('out of budget keeps the cap that was hit', async () => {
    const { run } = setup([{ error: 'out_of_budget', scope: 'monthly' }]);
    expect(await run()).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'monthly' });
  });

  test('on the second call it is the error, not invalid_draft', async () => {
    const { run } = setup([text(OVERLAPPING), { error: 'out_of_budget', scope: 'daily' }]);
    expect(await run()).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'daily' });
  });

  test('on the second call it is the error of a model that gave no cap, with no cap', async () => {
    const { run } = setup([text(OVERLAPPING), { error: 'timeout' }]);
    expect(await run()).toStrictEqual({ ok: false, error: 'timeout' });
  });
});
