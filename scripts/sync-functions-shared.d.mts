export const SHARED_SOURCES: readonly string[];
export const SHARED_TARGET: string;
export function withExtensions(source: string): string;
export function renderShared(root: string): Record<string, string>;
export function syncShared(root: string): string[];
export function outOfDate(root: string): string[];
