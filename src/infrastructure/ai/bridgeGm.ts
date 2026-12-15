import type { GmGateway } from '../../application/ai/GmGateway';
import { createSupabaseGm, type SupabaseGmApi } from '../supabase/supabaseGm';
import { BRIDGE_TOKEN_HEADER, BRIDGE_TOKEN_PATH } from './bridgeProtocol';

export type BridgeGmDeps = {
  /** The bridge's address. */
  url: string;
  fetch(input: string, init?: RequestInit): Promise<Response>;
  /** The JWT of the person signed in, if there is one. */
  accessToken(): Promise<string | null>;
};

/**
 * A call to the `gm` function made to the local bridge instead, for playing with a model on the
 * developer's machine. Dev only: the token is read at request time, and the answers and errors are
 * read exactly as the function's are.
 */
export function createBridgeFunctions(deps: BridgeGmDeps): SupabaseGmApi['functions'] {
  return {
    async invoke(_name, { body }) {
      const tokenResponse = await deps.fetch(BRIDGE_TOKEN_PATH);
      if (!tokenResponse.ok) throw new TypeError('the bridge token is not served');
      const jwt = await deps.accessToken();
      const response = await deps.fetch(deps.url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [BRIDGE_TOKEN_HEADER]: await tokenResponse.text(),
          ...(jwt === null ? {} : { Authorization: `Bearer ${jwt}` }),
        },
        body: JSON.stringify(body),
      });
      if (!response.ok)
        return { data: null, error: { name: 'FunctionsHttpError', context: response } };
      return { data: await response.json(), error: null };
    },
  };
}

/** The game master's turn asked of the local bridge instead of the `gm` function. */
export const createBridgeGm = (deps: BridgeGmDeps): GmGateway =>
  createSupabaseGm({ functions: createBridgeFunctions(deps) });
