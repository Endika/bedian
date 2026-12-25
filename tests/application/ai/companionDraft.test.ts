import { describe, expect, test } from 'vitest';
import { draftCompanion } from '../../../src/application/ai/companionDraft';
import { buildCompanionPrompt } from '../../../src/application/ai/companionPrompt';
import { buildRetryPrompt } from '../../../src/application/ai/dossierPrompt';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { createScriptedTextModel, type TextStep } from '../../fakes/scriptedTextModel';
import { COMPANION_ID, makeCompanion, RAW_CLERIC } from '../campaign/companion/companionFixtures';
import { profile } from '../character/wizard/wizardHarness';

const INPUT = {
  concept: 'Una clériga gruñona que odia los barcos.',
  level: 3,
  tableSettings: DEFAULT_TABLE_SETTINGS,
  profile,
  taken: [],
};

function setup(script: readonly TextStep[], input = INPUT) {
  const model = createScriptedTextModel(script);
  const run = () => draftCompanion({ model, newId: () => COMPANION_ID }, input);
  return { model, run };
}
const text = (value: unknown) => JSON.stringify(value);

describe('a draft that is valid the first time', () => {
  test('is built, after one call with the prompt of the concept', async () => {
    const { model, run } = setup([text(RAW_CLERIC)]);
    expect(await run()).toStrictEqual({ ok: true, companion: makeCompanion() });
    expect(model.requests).toStrictEqual([buildCompanionPrompt(INPUT)]);
  });
});

describe('a draft that is refused', () => {
  test('is asked for again once, with the prompt, what was wrong and the answer', async () => {
    const wrong = { ...RAW_CLERIC, classId: 'mago' };
    const { model, run } = setup([text(wrong), text(RAW_CLERIC)]);
    expect(await run()).toStrictEqual({ ok: true, companion: makeCompanion() });
    expect(model.requests).toHaveLength(2);
    expect(model.requests[1]).toStrictEqual(
      buildRetryPrompt(buildCompanionPrompt(INPUT), text(wrong), [
        { path: 'classId', reason: 'not_offered', detail: 'mago' },
      ]),
    );
  });

  test('is asked for again when what the model chose is refused by the build, not only by the reading', async () => {
    const noPackages = {
      ...profile,
      classes: profile.classes.map((klass) => ({ ...klass, startingEquipment: [] })),
    } as typeof profile;
    const { model, run } = setup([text(RAW_CLERIC), text(RAW_CLERIC)], {
      ...INPUT,
      profile: noPackages,
    });
    expect(await run()).toStrictEqual({ ok: false, error: 'invalid_draft' });
    expect(model.requests[1]?.user).toContain('- class: equipment-package-unknown');
  });
});

describe('when the model fails', () => {
  test.each(['out_of_budget'] as const)(
    'its error %s is the answer, and it is not asked again',
    async (error) => {
      const { model, run } = setup([{ error }, text(RAW_CLERIC)]);
      expect(await run()).toStrictEqual({ ok: false, error });
      expect(model.requests).toHaveLength(1);
    },
  );

  test('the spend cap is said, at the first call and at the retry', async () => {
    const first = setup([{ error: 'out_of_budget', scope: 'daily' }]);
    expect(await first.run()).toStrictEqual({ ok: false, error: 'out_of_budget', scope: 'daily' });
    const retry = setup(['nada', { error: 'out_of_budget', scope: 'monthly' }]);
    expect(await retry.run()).toStrictEqual({
      ok: false,
      error: 'out_of_budget',
      scope: 'monthly',
    });
  });
});
