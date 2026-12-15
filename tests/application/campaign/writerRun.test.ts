import { describe, expect, test } from 'vitest';
import type { WriterResult } from '../../../src/application/campaign/dossier/CampaignWriter';
import { createWriterRun } from '../../../src/application/campaign/writerRun';

function manual() {
  const answers: ((result: WriterResult<string>) => void)[] = [];
  const calls: number[] = [];
  const run = createWriterRun(
    (input: number) =>
      new Promise<WriterResult<string>>((resolve) => {
        calls.push(input);
        answers.push(resolve);
      }),
  );
  return {
    run,
    calls,
    answer: (index: number, result: WriterResult<string>) => answers[index]!(result),
  };
}

describe('createWriterRun', () => {
  test('gives the value and is free again', async () => {
    const { run, calls, answer } = manual();
    const outcome = run.start(7);
    expect(run.busy).toBe(true);
    answer(0, { ok: true, value: 'hola' });
    expect(await outcome).toStrictEqual({ kind: 'done', value: 'hola' });
    expect(calls).toStrictEqual([7]);
    expect(run.busy).toBe(false);
  });

  test('gives the failure as it came', async () => {
    const { run, answer } = manual();
    const outcome = run.start(1);
    answer(0, { ok: false, error: 'timeout' });
    expect(await outcome).toStrictEqual({
      kind: 'failed',
      failure: { ok: false, error: 'timeout' },
    });
    expect(run.busy).toBe(false);
  });

  test('does not start a second request while one runs', async () => {
    const { run, calls, answer } = manual();
    const first = run.start(1);
    expect(await run.start(2)).toBeNull();
    answer(0, { ok: true, value: 'a' });
    await first;
    expect(calls).toStrictEqual([1]);
  });

  test('a cancelled request is dropped and frees the run for a new one', async () => {
    const { run, answer } = manual();
    const first = run.start(1);
    run.cancel();
    expect(run.busy).toBe(false);
    const second = run.start(2);
    answer(0, { ok: true, value: 'late' });
    expect(await first).toStrictEqual({ kind: 'ignored' });
    expect(run.busy).toBe(true);
    answer(1, { ok: true, value: 'b' });
    expect(await second).toStrictEqual({ kind: 'done', value: 'b' });
  });
});
