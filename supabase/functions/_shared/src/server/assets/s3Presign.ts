// Generated from src/server/assets/s3Presign.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type S3Credentials = { accessKeyId: string; secretAccessKey: string };

export type PresignRequest = {
  method: 'GET' | 'PUT' | 'HEAD' | 'DELETE';
  /** `https://host`, with no path. */
  endpoint: string;
  /** The path as it is, unencoded, starting with a slash. */
  path: string;
  query?: Record<string, string>;
  /** Headers that must be sent exactly as signed, besides `host`. */
  headers?: Record<string, string>;
  expiresInSeconds: number;
  at: Date;
  region: string;
  service: string;
  credentials: S3Credentials;
};

const ALGORITHM = 'AWS4-HMAC-SHA256';
const encoder = new TextEncoder();

/** RFC 3986 encoding as AWS wants it: every byte but the unreserved ones becomes `%XX`. */
const uriEncode = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

const toHex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const sha256Hex = async (text: string): Promise<string> =>
  toHex(await crypto.subtle.digest('SHA-256', encoder.encode(text)));

async function hmac(key: ArrayBuffer | string, message: string): Promise<ArrayBuffer> {
  const raw = typeof key === 'string' ? encoder.encode(key) : key;
  const imported = await crypto.subtle.importKey(
    'raw',
    raw,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return crypto.subtle.sign('HMAC', imported, encoder.encode(message));
}

/**
 * A URL that lets whoever holds it make one request until it expires, signed with AWS Signature
 * Version 4 in the query string. The body is not signed, so it can be anything the signed headers allow.
 */
export async function presignUrl(request: PresignRequest): Promise<string> {
  const { host } = new URL(request.endpoint);
  const iso = request.at.toISOString().replace(/[-:]|\.\d{3}/g, '');
  const day = iso.slice(0, 8);
  const scope = `${day}/${request.region}/${request.service}/aws4_request`;

  const headers = new Map<string, string>([['host', host]]);
  for (const [name, value] of Object.entries(request.headers ?? {})) {
    headers.set(name.toLowerCase(), value.trim().replace(/\s+/g, ' '));
  }
  const names = [...headers.keys()].sort();
  const signedHeaders = names.join(';');

  // Names are unique, so sorting them alone is enough; the default sort compares code units, which
  // for the ASCII of an encoded name is the byte order AWS asks for.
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

  let key = await hmac(`AWS4${request.credentials.secretAccessKey}`, day);
  for (const part of [request.region, request.service, 'aws4_request']) key = await hmac(key, part);
  const signature = toHex(await hmac(key, stringToSign));
  return `${request.endpoint}${path}?${query}&X-Amz-Signature=${signature}`;
}
