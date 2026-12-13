import { parseEnv } from 'node:util';
import type { GameMasterAI } from '../../application/ai/GameMasterAI';
import { composeGm, type GmCompositionDeps } from '../../composition/composeGm';
import {
  type ClaudeRun,
  createClaudeCodeGameMaster,
} from '../../infrastructure/ai/claudeCodeGameMaster';
import { freePrices } from '../../infrastructure/ai/freePrices';
import { createOllamaGameMaster, type OllamaFetch } from '../../infrastructure/ai/ollamaGameMaster';
import { createSrdProfileSource } from '../../infrastructure/character/srdProfileSource';
import { createSrdRuleProfiles } from '../../infrastructure/character/srdRuleProfiles';
import {
  createServerSceneSource,
  type ServerSceneApi,
} from '../../infrastructure/supabase/serverSceneSource';
import { GM_MAX_OUTPUT_TOKENS } from '../../server/ai/gmTurnHandler';
import type { AuthApi } from '../../server/auth';
import { type BridgeEnv, readBridgeEnv } from './bridgeEnv';
import { createBridgeGuard, DEV_ORIGINS } from './bridgeGuard';
import { type CallRecorder, createCallRecorder } from './callRecorder';
import { withCallsEndpoint } from './callsEndpoint';
import { createFreeLedger } from './freeLedger';
import { LOOPBACK, listenLocal } from './localServer';
import { createRawCapture } from './rawCapture';
import { createToken, writeTokenFile } from './token';

/** A local model is slower than Bedrock: one call may take two minutes. */
export const BRIDGE_CALL_TIMEOUT_MS = 120_000;
export const OLLAMA_URL = 'http://127.0.0.1:11434';
const OLLAMA_CONTEXT_TOKENS = 16_384;
const OLLAMA_PREFIX = 'ollama:';

/** The model the environment names: Claude Code through the given runner, or an Ollama model. */
export function createBridgeGameMaster(
  model: string,
  deps: { run: ClaudeRun; fetch: OllamaFetch },
): GameMasterAI {
  if (model.startsWith(OLLAMA_PREFIX)) {
    return createOllamaGameMaster(deps.fetch, {
      model: model.slice(OLLAMA_PREFIX.length),
      url: OLLAMA_URL,
      maxOutputTokens: GM_MAX_OUTPUT_TOKENS,
      contextTokens: OLLAMA_CONTEXT_TOKENS,
      timeoutMs: BRIDGE_CALL_TIMEOUT_MS,
    });
  }
  return createClaudeCodeGameMaster(deps.run);
}

/** Builds a Supabase client; the real one is `createClient` of supabase-js, injected so this code does not import it. */
export type CreateClient = (url: string, key: string, options: object) => unknown;

export type BridgeDeps = {
  /** The text of `.env.bridge`. */
  envText: string;
  tokenFile: string;
  createClient: CreateClient;
  run: ClaudeRun;
  fetch: OllamaFetch;
  randomBytes(size: number): Uint8Array;
  /** Milliseconds since the epoch. */
  now(): number;
  /** Called with a short fixed code, never with text from a person or a model. */
  log(code: string): void;
};

const noSession = { auth: { persistSession: false, autoRefreshToken: false } };

/**
 * Plays the game master's turn on this machine: the same composition as the `gm` function, with a
 * model that costs nothing, behind a token of this run, on the loopback interface only.
 */
export async function startBridge(deps: BridgeDeps): Promise<{
  port: number;
  token: string;
  env: BridgeEnv;
  calls: CallRecorder;
  close(): Promise<void>;
}> {
  const values = parseEnv(deps.envText);
  const env = readBridgeEnv((name) => values[name]);
  const token = createToken(deps.randomBytes);
  const capture = createRawCapture();
  const recorder = createCallRecorder({ capture, now: deps.now, model: env.model });
  // The structural check of supabase-js's generic query builder is too deep, as in the Edge Functions.
  const admin = deps.createClient(
    env.url,
    env.serviceRoleKey,
    noSession,
  ) as GmCompositionDeps['admin'];
  const handle = composeGm({
    admin,
    gm: recorder.record(
      createBridgeGameMaster(env.model, {
        run: capture.run(deps.run),
        fetch: capture.fetch(deps.fetch),
      }),
    ),
    scenes: createServerSceneSource(
      admin as unknown as ServerSceneApi,
      createSrdRuleProfiles(createSrdProfileSource()),
    ),
    ledger: createFreeLedger(),
    prices: freePrices([env.model]),
    log: deps.log,
    authApiFor: (jwt) =>
      (
        deps.createClient(env.url, env.anonKey, {
          ...noSession,
          global: { headers: { Authorization: `Bearer ${jwt}` } },
        }) as { auth: AuthApi }
      ).auth,
    allowedOrigin: DEV_ORIGINS[0] as string,
  });
  const server = await listenLocal({
    host: LOOPBACK,
    port: env.port,
    handle: createBridgeGuard({
      token,
      origins: DEV_ORIGINS,
      handle: withCallsEndpoint(recorder, handle),
    }),
  });
  writeTokenFile(deps.tokenFile, token);
  return { ...server, token, env, calls: recorder };
}
