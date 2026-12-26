/** Null for a profile this server does not know. */
export type ByProfile<T> = (profileId: string) => T | null;
