/** A token count the provider reported, or 0 when it did not. */
export const count = (value: unknown): number => (typeof value === 'number' ? value : 0);
