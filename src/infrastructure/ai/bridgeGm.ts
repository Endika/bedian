import type { GmGateway } from '../../application/ai/GmGateway';
import { BRIDGE_UNREACHABLE } from '../supabase/functionErrors';
import { createSupabaseGm, type SupabaseGmApi } from '../supabase/supabaseGm';
import { BRIDGE_TOKEN_HEADER, BRIDGE_TOKEN_PATH } from './bridgeProtocol';

export type BridgeGmDeps = {
  url: string;
  fetch(input: string, init?: RequestInit): Promise<Response>;
  accessToken(): Promise<string | null>;
};

/** Dev only: the token is read at request time, and answers and errors are read as the function's are. */
export function createBridgeFunctions(deps: BridgeGmDeps): SupabaseGmApi['functions'] {
  return {
    async invoke(_name, { body }) {
      const tokenResponse = await deps.fetch(BRIDGE_TOKEN_PATH);
      // The dev server has no token while the bridge has not started.
      if (!tokenResponse.ok) return { data: null, error: { name: BRIDGE_UNREACHABLE } };
      const jwt = await deps.accessToken();
      const headers = {
        'Content-Type': 'application/json',
        [BRIDGE_TOKEN_HEADER]: await tokenResponse.text(),
        ...(jwt === null ? {} : { Authorization: `Bearer ${jwt}` }),
      };
      let response: Response;
      try {
        response = await deps.fetch(deps.url, {
          method: 'POST',
          headers,
          body: JSON.stringify(body),
        });
      } catch {
        return { data: null, error: { name: BRIDGE_UNREACHABLE } };
      }
      if (!response.ok)
        return { data: null, error: { name: 'FunctionsHttpError', context: response } };
      return { data: await response.json(), error: null };
    },
  };
}

export const createBridgeGm = (deps: BridgeGmDeps): GmGateway =>
  createSupabaseGm({ functions: createBridgeFunctions(deps) });
