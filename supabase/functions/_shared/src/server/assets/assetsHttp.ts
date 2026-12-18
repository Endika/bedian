// Generated from src/server/assets/assetsHttp.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { bearerJwt, createResponder, parseJson, readLimited } from '../http.ts';
import type { ConfirmError, ConfirmReply } from './confirmUploadHandler.ts';
import type { DeleteAccountReply } from './deleteAccountHandler.ts';
import type { SignError, SignReply } from './signUrlsHandler.ts';
import type { TidyError, TidyReply } from './tidyHandler.ts';
import type { UploadUrlError, UploadUrlReply } from './uploadUrlHandler.ts';

export type AssetsHttpDeps = {
  /** The id of the person a JWT belongs to, or null if it is not a valid session. */
  authenticate(jwt: string): Promise<string | null>;
  uploadUrl(userId: string, body: unknown): Promise<UploadUrlReply>;
  confirmUpload(userId: string, body: unknown): Promise<ConfirmReply>;
  signUrls(userId: string, body: unknown): Promise<SignReply>;
  tidy(userId: string, body: unknown): Promise<TidyReply>;
  deleteAccount(userId: string): Promise<DeleteAccountReply>;
  allowedOrigin: string;
};

const MAX_BODY_BYTES = 4096;

type Failure =
  | UploadUrlError
  | ConfirmError
  | SignError
  | TidyError
  | 'unauthorized'
  | 'method_not_allowed'
  | 'payload_too_large';

const STATUS: Record<Failure, number> = {
  invalid_request: 400,
  unsupported_type: 415,
  unauthorized: 401,
  not_found: 404,
  method_not_allowed: 405,
  quota_exceeded: 409,
  not_uploaded: 409,
  too_large: 413,
  payload_too_large: 413,
  rejected: 422,
  unavailable: 500,
};

/**
 * Turns a request into a response. The route is the last part of the path
 * (`upload-url`, `confirm-upload`, `sign`, `tidy`, `delete-account`). No error ever carries more than a
 * short code, and what is answered is never kept by a cache: it holds signed URLs.
 */
export function createAssetsHttpHandler(deps: AssetsHttpDeps) {
  const { preflight, json } = createResponder(deps.allowedOrigin, { 'Cache-Control': 'no-store' });
  const fail = (error: Failure) => json(STATUS[error], { error });

  const routes = new Map<string, (userId: string, request: Request) => Promise<Response>>([
    [
      'upload-url',
      async (userId, request) => {
        const reply = await deps.uploadUrl(userId, await readBody(request));
        if (!reply.ok) return fail(reply.error);
        return json(200, { assetId: reply.assetId, url: reply.url, headers: reply.headers });
      },
    ],
    [
      'confirm-upload',
      async (userId, request) => {
        const reply = await deps.confirmUpload(userId, await readBody(request));
        return reply.ok ? json(200, { asset: reply.asset }) : fail(reply.error);
      },
    ],
    [
      'sign',
      async (userId, request) => {
        const reply = await deps.signUrls(userId, await readBody(request));
        if (!reply.ok) return fail(reply.error);
        return json(200, { urls: reply.urls, expiresAt: reply.expiresAt });
      },
    ],
    [
      'tidy',
      async (userId, request) => {
        const reply = await deps.tidy(userId, await readBody(request));
        return reply.ok ? json(200, {}) : fail(reply.error);
      },
    ],
    ['delete-account', async (userId) => json(200, await deps.deleteAccount(userId))],
  ]);

  return async (request: Request): Promise<Response> => {
    if (request.method === 'OPTIONS') return preflight();
    if (request.method !== 'POST') return fail('method_not_allowed');
    try {
      const jwt = bearerJwt(request);
      const userId = jwt ? await deps.authenticate(jwt) : null;
      if (!userId) return fail('unauthorized');
      const route = routes.get(new URL(request.url).pathname.split('/').pop() as string);
      if (!route) return fail('not_found');
      return await route(userId, request);
    } catch (error) {
      return error instanceof BodyTooLarge ? fail('payload_too_large') : fail('unavailable');
    }
  };
}

class BodyTooLarge extends Error {}

async function readBody(request: Request): Promise<unknown> {
  const text = await readLimited(request, MAX_BODY_BYTES);
  if (text === null) throw new BodyTooLarge();
  return parseJson(text);
}
