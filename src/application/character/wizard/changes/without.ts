export const without = (ids: readonly string[], id: string): string[] =>
  ids.filter((candidate) => candidate !== id);
