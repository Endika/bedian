// Generated from src/server/assets/probe.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import type { ProbeResult, StorageProblem } from './ports.ts';

/**
 * Which variable a failed request to the bucket points at, from the status and the `Code` the
 * service answered with (or none, if there was no answer). Nothing but a variable name comes out.
 */
export function diagnoseProbe(status: number | null, code: string | null): ProbeResult {
  // A missing status compares as no number at all, so it never counts as a success.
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

/**
 * Runs the probe once and says what it found in one line: `R2 check: ok`, or the name of the
 * variable that is wrong, or `unknown`. It never throws and the line never holds more than that.
 */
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
