// Generated from src/server/assets/probe.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ProbeResult, StorageProblem } from './ports.ts';

/** Only a variable name comes out; `status` and `code` are null with no answer. */
export function diagnoseProbe(status: number | null, code: string | null): ProbeResult {
  if ((status as number) >= 200 && (status as number) < 300) return { ok: true };
  return { ok: false, problem: problemOf(status, code) };
}

function problemOf(status: number | null, code: string | null): StorageProblem {
  if (status === null) return 'R2_ACCOUNT_ID';
  if (code === 'InvalidAccessKeyId') return 'R2_ACCESS_KEY_ID';
  if (code === 'SignatureDoesNotMatch') return 'R2_SECRET_ACCESS_KEY';
  if (code === 'NoSuchBucket') return 'R2_BUCKET';
  return 'unknown';
}

/** Never throws, and the line never says more than `ok`, a variable name or `unknown`. */
export async function runStorageCheck(
  probe: () => Promise<ProbeResult>,
  log: (line: string) => void,
): Promise<void> {
  let line: string;
  try {
    const result = await probe();
    line = `R2 check: ${result.ok ? 'ok' : result.problem}`;
  } catch {
    line = 'R2 check: unknown';
  }
  log(line);
}
