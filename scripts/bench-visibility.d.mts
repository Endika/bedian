export function percentile(sorted: number[], fraction: number): number;

export function summarize(samples: number[]): { p50: number; p95: number };

export function bench(
  run: () => void,
  runs: number,
  now?: () => number,
): { p50: number; p95: number };

export function main(
  run: () => void,
  label: string,
  runs?: number,
  log?: (line: string) => void,
): { p50: number; p95: number };
