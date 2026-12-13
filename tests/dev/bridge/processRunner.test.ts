import { chmodSync, mkdtempSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, test } from 'vitest';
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
else {
  let input = '';
  process.stdin.setEncoding('utf-8');
  process.stdin.on('data', (chunk) => (input += chunk));
  process.stdin.on('end', () => {
    console.error('this must be dropped');
    process.stdout.write(JSON.stringify({ args, input, cwd: process.cwd() }));
  });
}
`,
  );
  chmodSync(script, 0o755);
});

afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe('the process runner', () => {
  test('runs the command with the arguments as they are and the input on its standard input', async () => {
    const result = await createProcessRunner(script, 10_000)(['-p', '', 'a b'], 'the prompt é');
    expect(result.exitCode).toBe(0);
    expect(result.timedOut).toBe(false);
    const seen = JSON.parse(result.stdout) as { args: string[]; input: string; cwd: string };
    expect(seen.args).toStrictEqual(['-p', '', 'a b']);
    expect(seen.input).toBe('the prompt é');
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

  test('fails when the command is not there', async () => {
    await expect(createProcessRunner(path.join(dir, 'nothing'), 1000)([], '')).rejects.toThrow(
      /ENOENT/,
    );
  });
});
