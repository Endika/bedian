export interface BundleFile {
  name: string;
  gzipBytes: number;
}

export interface BundleCheck {
  ok: boolean;
  totalBytes: number;
}

export function checkBundleSize(files: BundleFile[], limitBytes: number): BundleCheck;

export function findInitialScripts(html: string): string[];

export function measureInitialScripts(distDir: string, base: string): BundleFile[];

export function measureDiceChunk(distDir: string): BundleFile | null;

export function findThreeLeaks(distDir: string): string[];

export function main(
  distDir: string,
  limitBytes?: number,
  diceLimitBytes?: number,
): {
  result: BundleCheck;
  dice?: (BundleFile & { ok: boolean }) | null;
  exitCode: number;
};
