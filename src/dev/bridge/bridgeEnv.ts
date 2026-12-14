export type BridgeEnv = {
  url: string;
  anonKey: string;
  serviceRoleKey: string;
  /** `claude-code` or `ollama:<model>`: also the name the usage is recorded under. */
  model: string;
  port: number;
};

export const DEFAULT_PORT = 8787;

const REQUIRED = [
  'SUPABASE_URL',
  'SUPABASE_ANON_KEY',
  'SUPABASE_SERVICE_ROLE_KEY',
  'GM_BRIDGE_MODEL',
] as const;
const MODEL = /^(claude-code|ollama:.+)$/;

function readPort(text: string | undefined): number {
  if (text === undefined || text === '') return DEFAULT_PORT;
  const port = Number(text);
  if (!Number.isInteger(port) || port < 0 || port > 65_535) {
    throw new Error('GM_BRIDGE_PORT must be a port number');
  }
  return port;
}

/** Reads what the bridge needs, or throws a message that names the variables and never their values. */
export function readBridgeEnv(get: (name: string) => string | undefined): BridgeEnv {
  const missing = REQUIRED.filter((name) => !get(name));
  if (missing.length > 0) throw new Error(`missing ${missing.join(', ')}`);
  const model = get('GM_BRIDGE_MODEL') as string;
  if (!MODEL.test(model)) throw new Error('GM_BRIDGE_MODEL must be claude-code or ollama:<model>');
  return {
    url: get('SUPABASE_URL') as string,
    anonKey: get('SUPABASE_ANON_KEY') as string,
    serviceRoleKey: get('SUPABASE_SERVICE_ROLE_KEY') as string,
    model,
    port: readPort(get('GM_BRIDGE_PORT')),
  };
}
