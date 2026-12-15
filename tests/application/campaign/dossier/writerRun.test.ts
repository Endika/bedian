import { describe, expect, test } from 'vitest';
import type { WriterResult } from '../../../../src/application/campaign/dossier/CampaignWriter';
import { createRun } from '../../../../src/application/campaign/dossier/writerRun';

function manual() {
  const calls: string[] = [];
  const answers: ((result: WriterResult<number>) => void)[] = [];
  const run = createRun(
    (input: string) =>
      new Promise<WriterResult<number>>((resolve) => {
        calls.push(input);
        answers.push(resolve);
      }),
  );
  return {
    run,
    calls,
    answer: (index: number, result: WriterResult<number>) => answers[index]?.(result),
  };
}

describe('createRun', () => {
  test('asks with the input and gives what came back', async () => {
    const { run, calls, answer } = manual();
    const outcome = run.start('a');
    expect(run.busy).toBe(true);
    answer(0, { ok: true, value: 7 });
    expect(await outcome).toStrictEqual({ kind: 'done', value: 7 });
    expect(calls).toStrictEqual(['a']);
    expect(run.busy).toBe(false);
  });

  test('gives the failure as it came, with its cap', async () => {
    const { run, answer } = manual();
    const outcome = run.start('a');
    answer(0, { ok: false, error: 'out_of_budget', scope: 'monthly' });
    expect(await outcome).toStrictEqual({
      kind: 'failed',
      failure: { ok: false, error: 'out_of_budget', scope: 'monthly' },
    });
    expect(run.busy).toBe(false);
  });

  test('does not ask twice at once, and asks again when the first is over', async () => {
    const { run, calls, answer } = manual();
    const first = run.start('a');
    expect(await run.start('b')).toBeNull();
    answer(0, { ok: true, value: 1 });
    await first;
    const second = run.start('c');
    answer(1, { ok: true, value: 2 });
    expect(await second).toStrictEqual({ kind: 'done', value: 2 });
    expect(calls).toStrictEqual(['a', 'c']);
  });

  test('drops the answer of a request that was cancelled, and is free to ask again at once', async () => {
    const { run, answer } = manual();
    const cancelled = run.start('a');
    run.cancel();
    expect(run.busy).toBe(false);
    const next = run.start('b');
    answer(0, { ok: true, value: 1 });
    expect(await cancelled).toStrictEqual({ kind: 'ignored' });
    expect(run.busy).toBe(true);
    answer(1, { ok: true, value: 2 });
    expect(await next).toStrictEqual({ kind: 'done', value: 2 });
  });
});
