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

export interface IconsMeasure {
  count: number;
  gzipBytes: number;
}

export function measureIcons(iconsDir: string): IconsMeasure;

export function main(
  distDir: string,
  limitBytes?: number,
  diceLimitBytes?: number,
  icons?: { dir: string; limitBytes: number } | null,
): {
  result: BundleCheck;
  dice?: (BundleFile & { ok: boolean }) | null;
  icons?: (IconsMeasure & { ok: boolean }) | null;
  exitCode: number;
};
