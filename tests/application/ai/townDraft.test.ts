import { expect, test } from 'vitest';
import { buildRetryPrompt } from '../../../src/application/ai/dossierPrompt';
import { draftTown } from '../../../src/application/ai/townDraft';
import { buildTownPrompt } from '../../../src/application/ai/townPrompt';
import { DEFAULT_TABLE_SETTINGS } from '../../../src/domain/campaign/tableSettings';
import { personId } from '../../domain/ambient/townFixtures';
import { createScriptedTextModel, type TextStep } from '../../fakes/scriptedTextModel';

const INPUT = {
  request: 'El mercado.',
  count: 4,
  people: [],
  cast: [],
  portraits: [{ id: 'gente-nina', name: 'Niña' }],
  tableSettings: DEFAULT_TABLE_SETTINGS,
};
const TILA = {
  name: 'Tila',
  role: 'Panadera',
  portrait: 'gente-nina',
  profile: 'Madruga.',
  moves: 'stay',
  lines: ['¡Pan!'],
};
const GOOD = JSON.stringify({ people: [TILA], talks: [] });
const PEOPLE = { ok: true, town: { people: [{ ...TILA, id: personId(1) }], talks: [] } };
const ISSUES = [{ path: 'people', reason: 'must have people with a "name" and their "lines"' }];

function setup(...script: TextStep[]) {
  const model = createScriptedTextModel(script);
  const newId = () => personId(1).slice('vecino-'.length);
  return { model, run: () => draftTown({ model, newId }, INPUT) };
}

test('the people that are well written the first time cost one call', async () => {
  const { model, run } = setup(GOOD);
  expect(await run()).toStrictEqual(PEOPLE);
  expect(model.requests).toStrictEqual([buildTownPrompt(INPUT)]);
});

test('an answer with nobody is asked for again, saying what was wrong', async () => {
  const { model, run } = setup('nada', GOOD);
  expect(await run()).toStrictEqual(PEOPLE);
  expect(model.requests[1]).toStrictEqual(buildRetryPrompt(buildTownPrompt(INPUT), 'nada', ISSUES));
});

test('and once more only', async () => {
  const { model, run } = setup('nada', 'nada', GOOD);
  expect(await run()).toStrictEqual({ ok: false, error: 'invalid_draft' });
  expect(model.requests).toHaveLength(2);
});

test.each([
  ['at first', [{ error: 'timeout' as const }], 1],
  ['the second time', ['nada', { error: 'timeout' as const }], 2],
])('an error of the model %s is not asked again', async (_, script, calls) => {
  const { model, run } = setup(...script);
  expect(await run()).toMatchObject({ ok: false, error: 'timeout' });
  expect(model.requests).toHaveLength(calls);
});
