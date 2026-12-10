import type { SrdSource } from '../../src/content/srd-5.2/mapping/build';

export const SRD_COMMIT: string;

export const SRD_FILES: Readonly<Record<keyof SrdSource, string>>;

export function sourceUrl(fileName: string): string;

export function readSource(readJson: (fileName: string) => unknown): SrdSource;
