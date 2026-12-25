import { chmodSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, test, vi } from 'vitest';
import { createProcessRunner } from '../../../src/dev/bridge/processRunner';

let dir: string;
let script: string;

beforeAll(() => {
  dir = mkdtempSync(path.join(tmpdir(), 'runner-'));
  script = path.join(dir, 'fake-claude');
  // Answers with what it was given: its arguments, its input and the folder it runs in.
  writeFileSync(
    script,
    `#!/usr/bin/env node
const args = process.argv.slice(2);
if (args[0] === 'hang') setInterval(() => {}, 1000);
else if (args[0] === 'exit') process.exit(Number(args[1]));
else if (args[0] === 'early') process.exit(0);
else if (args[0] === 'noisy') {
  require('node:fs').writeSync(2, 'x'.repeat(4_000_000));
  process.stdout.write('done');
} else if (args[0] === 'gone') {
  require('node:fs').rmSync(process.cwd(), { recursive: true });
}
else {
  let input = '';
  process.stdin.setEncoding('utf-8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => {
    console.error('this must be dropped');
    process.stdout.write(JSON.stringify({ args, input, cwd: process.cwd(), thinking: process.env.MAX_THINKING_TOKENS, home: process.env.HOME }));
  });
}
`,
  );
  chmodSync(script, 0o755);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe('the process runner', () => {
  test('runs the command with the arguments as they are and the input on its standard input', async () => {
    const result = await createProcessRunner(script, 10_000)(['-p', '', 'a b'], 'the prompt é');
    expect(result.exitCode).toBe(0);
    expect(result.timedOut).toBe(false);
    const seen = JSON.parse(result.stdout) as { args: string[]; input: string; cwd: string };
    expect(seen.args).toStrictEqual(['-p', '', 'a b']);
    expect(seen.input).toBe('the prompt é');
  });

  test('keeps the environment, but for letting the model think first', async () => {
    vi.stubEnv('MAX_THINKING_TOKENS', '9000');
    vi.stubEnv('HOME', '/home/somebody');
    const { stdout } = await createProcessRunner(script, 10_000)([], '');
    expect(JSON.parse(stdout)).toMatchObject({ thinking: '0', home: '/home/somebody' });
  });

  test('runs in a fresh empty folder of its own, which is gone afterwards', async () => {
    const run = createProcessRunner(script, 10_000);
    const first = JSON.parse((await run([], '')).stdout) as { cwd: string };
    const second = JSON.parse((await run([], '')).stdout) as { cwd: string };
    expect(first.cwd).not.toBe(second.cwd);
    expect(path.basename(first.cwd)).toMatch(/^gm-bridge-/);
    expect(path.dirname(first.cwd)).toBe(realpathSync(tmpdir()));
    expect(readdirSync(tmpdir())).not.toContain(path.basename(first.cwd));
  });

  test('reports the exit code of the process', async () => {
    const run = createProcessRunner(script, 10_000);
    expect((await run(['exit', '3'], '')).exitCode).toBe(3);
    expect((await run(['early'], 'ignored input')).exitCode).toBe(0);
  });

  test('copes with a process that is gone before it has read all its input', async () => {
    const result = await createProcessRunner(script, 10_000)(['early'], 'x'.repeat(8_000_000));
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('');
  });

  test('kills a process that outlives the timeout and says so', async () => {
    const started = Date.now();
    const result = await createProcessRunner(script, 300)(['hang'], '');
    expect(result.timedOut).toBe(true);
    expect(result.exitCode).toBeNull();
    expect(Date.now() - started).toBeLessThan(5000);
  });

  test('does not call a fast process a timeout', async () => {
    const result = await createProcessRunner(script, 60_000)(['exit', '0'], '');
    expect(result.timedOut).toBe(false);
  });

  test('drops what the process writes on its error output instead of waiting for someone to read it', async () => {
    const result = await createProcessRunner(script, 10_000)(['noisy'], '');
    expect(result.timedOut).toBe(false);
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('done');
  });

  test('does not leave its timer behind, whether the process ends or cannot start', async () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await createProcessRunner(script, 60_000)(['exit', '0'], '');
    expect(vi.getTimerCount()).toBe(0);
    await expect(createProcessRunner(path.join(dir, 'nothing'), 60_000)([], '')).rejects.toThrow();
    expect(vi.getTimerCount()).toBe(0);
  });

  test('copes with a folder that is already gone when the process ends', async () => {
    const result = await createProcessRunner(script, 10_000)(['gone'], '');
    expect(result.exitCode).toBe(0);
  });

  test('copes with a folder that is already gone when the command cannot start', async () => {
    const own = mkdtempSync(path.join(tmpdir(), 'runner-tmp-'));
    vi.stubEnv('TMPDIR', own);
    try {
      const failing = createProcessRunner(path.join(dir, 'nothing'), 10_000)([], '');
      for (const name of readdirSync(own)) rmSync(path.join(own, name), { recursive: true });
      await expect(failing).rejects.toThrow(/ENOENT/);
    } finally {
      rmSync(own, { recursive: true, force: true });
    }
  });

  test('fails when the command is not there', async () => {
    await expect(createProcessRunner(path.join(dir, 'nothing'), 1000)([], '')).rejects.toThrow(
      /ENOENT/,
    );
  });
});
