// Generated from src/server/assets/env.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type R2Env = {
  accessKeyId: string;
  secretAccessKey: string;
  accountId: string;
  bucket: string;
};

const NAMES = {
  accessKeyId: 'R2_ACCESS_KEY_ID',
  secretAccessKey: 'R2_SECRET_ACCESS_KEY',
  accountId: 'R2_ACCOUNT_ID',
  bucket: 'R2_BUCKET',
} as const;

/** Reads the R2 secrets, or throws naming the first variable that is missing and never a value. */
export function readR2Env(get: (name: string) => string | undefined): R2Env {
  const env = {} as R2Env;
  for (const [field, name] of Object.entries(NAMES) as [keyof R2Env, string][]) {
    const value = get(name);
    if (!value) throw new Error(`missing ${name}`);
    env[field] = value;
  }
  return env;
}
