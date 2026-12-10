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

export function main(
  distDir: string,
  limitBytes?: number,
): { result: BundleCheck; exitCode: number };
