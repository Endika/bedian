import { describe, expect, test } from 'vitest';
import type {
  CampaignWriter,
  DraftRequest,
  WriterResult,
} from '../../../../src/application/campaign/dossier/CampaignWriter';
import { createDraftRun } from '../../../../src/application/campaign/dossier/draftRun';
import type { Dossier } from '../../../../src/domain/campaign/dossier/Dossier';
import { makeDossier } from '../../../domain/campaign/dossier/dossierFixtures';

const INPUT = { request: 'Un pantano', players: { count: 1, levels: [1] } };

function manualWriter() {
  const calls: DraftRequest[] = [];
  const answers: ((result: WriterResult<Dossier>) => void)[] = [];
  const writer: CampaignWriter = {
    draft: (request) =>
      new Promise((resolve) => {
        calls.push(request);
        answers.push(resolve);
      }),
    draftMap: () => Promise.reject(new Error('a run of dossiers never asks for a map')),
  };
  return {
    writer,
    calls,
    answer: (index: number, result: WriterResult<Dossier>) => answers[index]!(result),
  };
}

describe('createDraftRun', () => {
  test('asks the writer for the campaign and what the form says, and gives the dossier', async () => {
    const { writer, calls, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const outcome = run.start(INPUT);
    expect(run.busy).toBe(true);
    answer(0, { ok: true, value: makeDossier() });
    expect(await outcome).toStrictEqual({ kind: 'drafted', dossier: makeDossier() });
    expect(calls).toStrictEqual([{ campaignId: 'c1', ...INPUT }]);
    expect(run.busy).toBe(false);
  });

  test('gives the failure as it came, with its cap', async () => {
    const { writer, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const outcome = run.start(INPUT);
    answer(0, { ok: false, error: 'out_of_budget', scope: 'monthly' });
    expect(await outcome).toStrictEqual({
      kind: 'failed',
      failure: { ok: false, error: 'out_of_budget', scope: 'monthly' },
    });
    expect(run.busy).toBe(false);
  });

  test('does not ask twice at once', async () => {
    const { writer, calls, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const first = run.start(INPUT);
    expect(await run.start(INPUT)).toBeNull();
    expect(calls).toHaveLength(1);
    answer(0, { ok: true, value: makeDossier() });
    await first;
  });

  test('can ask again once it ends', async () => {
    const { writer, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const first = run.start(INPUT);
    answer(0, { ok: false, error: 'unavailable' });
    await first;
    const second = run.start(INPUT);
    answer(1, { ok: true, value: makeDossier() });
    expect(await second).toMatchObject({ kind: 'drafted' });
  });

  test('ignores the answer of a request that was cancelled, whatever it is', async () => {
    const { writer, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const ok = run.start(INPUT);
    run.cancel();
    expect(run.busy).toBe(false);
    answer(0, { ok: true, value: makeDossier() });
    expect(await ok).toStrictEqual({ kind: 'ignored' });

    const failed = run.start(INPUT);
    run.cancel();
    answer(1, { ok: false, error: 'unavailable' });
    expect(await failed).toStrictEqual({ kind: 'ignored' });
  });

  test('a late answer of a cancelled request does not free the one that came after', async () => {
    const { writer, calls, answer } = manualWriter();
    const run = createDraftRun(writer, 'c1');
    const old = run.start(INPUT);
    run.cancel();
    const fresh = run.start(INPUT);
    expect(calls).toHaveLength(2);
    answer(0, { ok: true, value: makeDossier({ title: 'Vieja' }) });
    expect(await old).toStrictEqual({ kind: 'ignored' });
    expect(run.busy).toBe(true);
    answer(1, { ok: true, value: makeDossier({ title: 'Nueva' }) });
    expect(await fresh).toMatchObject({ dossier: { title: 'Nueva' } });
  });
});
