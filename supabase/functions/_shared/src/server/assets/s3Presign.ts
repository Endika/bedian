// Generated from src/server/assets/s3Presign.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
import { ALGORITHM, amzDate, sha256Hex, signString, uriEncode } from '../aws/sigv4.ts';

export type S3Credentials = { accessKeyId: string; secretAccessKey: string };

export type PresignRequest = {
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
  endpoint: string;
  /** Unencoded, starting with a slash. */
  path: string;
  query?: Record<string, string>;
  /** Sent exactly as signed; `host` is added. */
  headers?: Record<string, string>;
  expiresInSeconds: number;
  at: Date;
  region: string;
  service: string;
  credentials: S3Credentials;
};

/** AWS SigV4 in the query string; the body is not signed. */
export async function presignUrl(request: PresignRequest): Promise<string> {
  const { host } = new URL(request.endpoint);
  const iso = amzDate(request.at);
  const day = iso.slice(0, 8);
  const scope = `${day}/${request.region}/${request.service}/aws4_request`;

  const headers = new Map<string, string>([['host', host]]);
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    headers.set(name.toLowerCase(), value.trim().replace(/\s+/g, ' '));
  }
  const names = [...headers.keys()].sort();
  const signedHeaders = names.join(';');

  // Names are unique, and the default sort gives the byte order AWS asks for on ASCII.
  const params = Object.fromEntries(
    Object.entries({
      ...request.query,
      'X-Amz-Algorithm': ALGORITHM,
      'X-Amz-Credential': `${request.credentials.accessKeyId}/${scope}`,
      'X-Amz-Date': iso,
      'X-Amz-Expires': String(request.expiresInSeconds),
      'X-Amz-SignedHeaders': signedHeaders,
    }).map(([name, value]) => [uriEncode(name), uriEncode(value)]),
  );
  const query = Object.keys(params)
    .sort()
    .map((name) => `${name}=${params[name]}`)
    .join('&');

  const path = request.path.split('/').map(uriEncode).join('/');
  const canonicalRequest = [
    request.method,
    path,
    query,
    ...names.map((name) => `${name}:${headers.get(name)}`),
    '',
    signedHeaders,
    'UNSIGNED-PAYLOAD',
  ].join('\n');
  const stringToSign = [ALGORITHM, iso, scope, await sha256Hex(canonicalRequest)].join('\n');

  const signature = await signString(stringToSign, request.credentials.secretAccessKey, {
    day,
    region: request.region,
    service: request.service,
  });
  return `${request.endpoint}${path}?${query}&X-Amz-Signature=${signature}`;
}
