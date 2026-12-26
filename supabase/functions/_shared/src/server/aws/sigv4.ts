// Generated from src/server/aws/sigv4.ts by scripts/sync-functions-shared.mjs. Do not edit: run `npm run functions:sync`.
export type AwsCredentials = {
  accessKeyId: string;
  secretAccessKey: string;
  sessionToken?: string;
};

export type SignedRequest = {
  method: 'GET' | 'POST';
  /** Path already percent-encoded, no query. */
  url: string;
  /** Lowercase names; `host` is added. */
  headers: Record<string, string>;
  body: string;
  region: string;
  service: string;
  at: Date;
  credentials: AwsCredentials;
};

export const ALGORITHM = 'AWS4-HMAC-SHA256';
const encoder = new TextEncoder();

export const uriEncode = (value: string): string =>
  encodeURIComponent(value).replace(
    /[!'()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );

export const amzDate = (at: Date): string => at.toISOString().replace(/[-:]|\.\d{3}/g, '');

const toHex = (bytes: ArrayBuffer): string =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

export const sha256Hex = async (text: string): Promise<string> =>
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

export async function signString(
  stringToSign: string,
  secretAccessKey: string,
  scope: { day: string; region: string; service: string },
): Promise<string> {
  let key = await hmac(`AWS4${secretAccessKey}`, scope.day);
  for (const part of [scope.region, scope.service, 'aws4_request']) key = await hmac(key, part);
  return toHex(await hmac(key, stringToSign));
}

/** The path is encoded a second time in the canonical request, as every service but S3 does. */
export async function signHeaders(request: SignedRequest): Promise<Record<string, string>> {
  const { host, pathname } = new URL(request.url);
  const iso = amzDate(request.at);
  const day = iso.slice(0, 8);
  const scope = `${day}/${request.region}/${request.service}/aws4_request`;
  const payloadHash = await sha256Hex(request.body);

  const headers: Record<string, string> = {
    ...request.headers,
    'x-amz-content-sha256': payloadHash,
    'x-amz-date': iso,
  };
  const { sessionToken } = request.credentials;
  if (sessionToken !== undefined) headers['x-amz-security-token'] = sessionToken;

  const signed: Record<string, string> = { ...headers, host };
  const names = Object.keys(signed).sort();
  const signedHeaders = names.join(';');
  const canonicalRequest = [
    request.method,
    pathname.split('/').map(uriEncode).join('/'),
    '',
    ...names.map((name) => `${name}:${signed[name]}`),
    '',
    signedHeaders,
    payloadHash,
  ].join('\n');
  const stringToSign = [ALGORITHM, iso, scope, await sha256Hex(canonicalRequest)].join('\n');
  const signature = await signString(stringToSign, request.credentials.secretAccessKey, {
    day,
    region: request.region,
    service: request.service,
  });
  return {
    ...headers,
    authorization: `${ALGORITHM} Credential=${request.credentials.accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`,
  };
}
