// Generated from src/server/ai/bedrockEnv.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type BedrockEnv = {
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
  /** The application inference profile ARN the game master invokes. */
  modelId: string;
};

const ACCESS_KEY = 'AWS_ACCESS_KEY_ID';
const SECRET_KEY = 'AWS_SECRET_ACCESS_KEY';
const SESSION_TOKEN = 'AWS_SESSION_TOKEN';
const PROFILE = 'BEDROCK_GM_PROFILE_ARN';

const PROFILE_ARN =
  /^arn:aws:bedrock:([a-z]{2}(?:-[a-z]+)+-\d):\d{12}:application-inference-profile\/[A-Za-z0-9]+$/;

/**
 * Reads the Bedrock secrets of the game master. `null` means Bedrock is not configured (none of the
 * variables is set); a partial or malformed setting throws naming the variables, never a value.
 * The region comes from the profile ARN, as a system profile id carries none.
 */
export function readBedrockEnv(get: (name: string) => string | undefined): BedrockEnv | null {
  const read = (name: string) => get(name)?.trim() || undefined;
  const accessKeyId = read(ACCESS_KEY);
  const secretAccessKey = read(SECRET_KEY);
  const sessionToken = read(SESSION_TOKEN);
  const modelId = read(PROFILE);
  if (!accessKeyId && !secretAccessKey && !sessionToken && !modelId) return null;
  const missing = [
    [ACCESS_KEY, accessKeyId],
    [SECRET_KEY, secretAccessKey],
    [PROFILE, modelId],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name);
  if (!accessKeyId || !secretAccessKey || !modelId) {
    throw new Error(`missing ${missing.join(', ')}`);
  }
  const region = PROFILE_ARN.exec(modelId)?.[1];
  if (!region) throw new Error(`malformed ${PROFILE}`);
  return {
    region,
    accessKeyId,
    secretAccessKey,
    ...(sessionToken ? { sessionToken } : {}),
    modelId,
  };
}
