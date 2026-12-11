import path from 'node:path';
import { fileURLToPath } from 'node:url';

const RUNS = 200;

/** The value at or below which `fraction` of the sorted samples lie (nearest rank). */
export function percentile(sorted, fraction) {
  return sorted[Math.ceil(fraction * sorted.length) - 1];
}

export function summarize(samples) {
  const sorted = [...samples].sort((a, b) => a - b);
  return { p50: percentile(sorted, 0.5), p95: percentile(sorted, 0.95) };
}

/** Times `run` once to warm up and then `runs` times, in milliseconds. */
export function bench(run, runs, now = () => performance.now()) {
  run();
  const samples = Array.from({ length: runs }, () => {
    const start = now();
    run();
    return now() - start;
  });
  return summarize(samples);
}

export function main(run, label, runs = RUNS, log = console.log) {
  const { p50, p95 } = bench(run, runs);
  log(
    `computeVisibility, ${label}: p50 ${p50.toFixed(2)} ms, p95 ${p95.toFixed(2)} ms (${runs} runs)`,
  );
  return { p50, p95 };
}

/* v8 ignore start */
// Stryker disable all
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { createServer } = await import('vite');
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const server = await createServer({
    root,
    logLevel: 'silent',
    server: { middlewareMode: true },
    appType: 'custom',
  });
  try {
    const { benchScenario, bigScenario } = await server.ssrLoadModule(
      '/tests/domain/board/visibility/benchScenario.ts',
    );
    const { computeVisibility } = await server.ssrLoadModule(
      '/src/domain/board/visibility/computeVisibility.ts',
    );
    const { srdVision } = await server.ssrLoadModule('/src/domain/mechanics/srd/srdVision.ts');
    for (const [scenario, label] of [
      [benchScenario(), '40x30 with rooms, 4 lights, 4 viewers'],
      [bigScenario(), '60x60 open, 10 lights, 6 viewers'],
    ]) {
      const { map, viewers, lights } = scenario;
      main(() => computeVisibility(map, viewers, lights, srdVision), label);
    }
  } finally {
    await server.close();
  }
}
// Stryker restore all
/* v8 ignore stop */
