import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { ClaudeRun } from '../../infrastructure/ai/claudeCodeGameMaster';

/**
 * Runs a command with the prompt on its standard input, in a fresh empty folder so that it finds no
 * project, no memory and no settings of the machine's. It is killed when the time is up. What it
 * writes on its error output is dropped: it may repeat the prompt.
 */
export function createProcessRunner(command: string, timeoutMs: number): ClaudeRun {
  return (args, stdin) => {
    const cwd = mkdtempSync(path.join(tmpdir(), 'gm-bridge-'));
    return new Promise((resolve, reject) => {
      const child = spawn(command, [...args], { cwd, stdio: ['pipe', 'pipe', 'ignore'] });
      const chunks: Buffer[] = [];
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGKILL');
      }, timeoutMs);
      child.stdout.on('data', (chunk: Buffer) => {
        chunks.push(chunk);
      });
      child.stdin.on('error', () => {});
      child.once('error', (error) => {
        clearTimeout(timer);
        rmSync(cwd, { recursive: true, force: true });
        reject(error);
      });
      child.once('close', (exitCode) => {
        clearTimeout(timer);
        rmSync(cwd, { recursive: true, force: true });
        resolve({ exitCode, stdout: new TextDecoder().decode(Buffer.concat(chunks)), timedOut });
      });
      child.stdin.end(stdin);
    });
  };
}
