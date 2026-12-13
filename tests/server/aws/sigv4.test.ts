import { createHash, createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import {
  amzDate,
  type SignedRequest,
  sha256Hex,
  signHeaders,
  signString,
  uriEncode,
} from '../../../src/server/aws/sigv4';

const sha = (text: string) => createHash('sha256').update(text).digest('hex');
const mac = (key: Buffer | string, text: string) => createHmac('sha256', key).update(text).digest();

/** The signature computed with node:crypto from a canonical request written out by hand. */
const expectedSignature = (canonicalRequest: string, iso: string, secret: string) => {
  const day = iso.slice(0, 8);
  const toSign = `AWS4-HMAC-SHA256\n${iso}\n${day}/eu-west-1/bedrock/aws4_request\n${sha(canonicalRequest)}`;
  const key = mac(mac(mac(mac(`AWS4${secret}`, day), 'eu-west-1'), 'bedrock'), 'aws4_request');
  return mac(key, toSign).toString('hex');
};

const SECRET = 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY';
const BODY = '{"messages":[]}';

const request = (over: Partial<SignedRequest> = {}): SignedRequest => ({
  method: 'POST',
  url: 'https://bedrock-runtime.eu-west-1.amazonaws.com/model/arn%3Aaws%3Abedrock%3Aeu-west-1%3A1%3Aprofile%2Fx/converse',
  headers: { 'content-type': 'application/json' },
  body: BODY,
  region: 'eu-west-1',
  service: 'bedrock',
  at: new Date('2026-12-13T10:20:30.456Z'),
  credentials: { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: SECRET },
  ...over,
});

describe('signHeaders', () => {
  test('signs a POST with the path encoded twice, as a hand-written canonical request says', async () => {
    const canonical = [
      'POST',
      '/model/arn%253Aaws%253Abedrock%253Aeu-west-1%253A1%253Aprofile%252Fx/converse',
      '',
      'content-type:application/json',
      'host:bedrock-runtime.eu-west-1.amazonaws.com',
      `x-amz-content-sha256:${sha(BODY)}`,
      'x-amz-date:20261213T102030Z',
      '',
      'content-type;host;x-amz-content-sha256;x-amz-date',
      sha(BODY),
    ].join('\n');
    const signature = expectedSignature(canonical, '20261213T102030Z', SECRET);
    expect(await signHeaders(request())).toStrictEqual({
      'content-type': 'application/json',
      'x-amz-content-sha256': sha(BODY),
      'x-amz-date': '20261213T102030Z',
      authorization:
        'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20261213/eu-west-1/bedrock/aws4_request, ' +
        `SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date, Signature=${signature}`,
    });
  });

  test('signs and sends the session token when there is one', async () => {
    const canonical = [
      'POST',
      '/model/m/converse',
      '',
      'content-type:application/json',
      'host:bedrock-runtime.eu-west-1.amazonaws.com',
      `x-amz-content-sha256:${sha(BODY)}`,
      'x-amz-date:20261213T102030Z',
      'x-amz-security-token:TOKEN/+=',
      '',
      'content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token',
      sha(BODY),
    ].join('\n');
    const signature = expectedSignature(canonical, '20261213T102030Z', SECRET);
    const headers = await signHeaders(
      request({
        url: 'https://bedrock-runtime.eu-west-1.amazonaws.com/model/m/converse',
        credentials: {
          accessKeyId: 'AKIAIOSFODNN7EXAMPLE',
          secretAccessKey: SECRET,
          sessionToken: 'TOKEN/+=',
        },
      }),
    );
    expect(headers['x-amz-security-token']).toBe('TOKEN/+=');
    expect(headers.authorization).toBe(
      'AWS4-HMAC-SHA256 Credential=AKIAIOSFODNN7EXAMPLE/20261213/eu-west-1/bedrock/aws4_request, ' +
        `SignedHeaders=content-type;host;x-amz-content-sha256;x-amz-date;x-amz-security-token, Signature=${signature}`,
    );
  });

  test('signs the method, the body and the secret: changing any of them changes the signature', async () => {
    const signatureOf = async (over: Partial<SignedRequest>) =>
      (await signHeaders(request(over))).authorization;
    const base = await signatureOf({});
    expect(await signatureOf({})).toBe(base);
    expect(await signatureOf({ method: 'GET' })).not.toBe(base);
    expect(await signatureOf({ body: '{}' })).not.toBe(base);
    expect(
      await signatureOf({
        credentials: { accessKeyId: 'AKIAIOSFODNN7EXAMPLE', secretAccessKey: 'x' },
      }),
    ).not.toBe(base);
  });
});

describe('the pieces', () => {
  test("uriEncode leaves the unreserved characters and encodes everything else, even !'()*", () => {
    expect(uriEncode("aZ09-_.~ /:!'()*")).toBe('aZ09-_.~%20%2F%3A%21%27%28%29%2A');
  });

  test('amzDate drops separators and milliseconds', () => {
    expect(amzDate(new Date('2026-01-02T03:04:05.678Z'))).toBe('20260102T030405Z');
  });

  test('sha256Hex is the hex digest', async () => {
    expect(await sha256Hex('abc')).toBe(sha('abc'));
  });

  test('signString derives the key from secret, day, region and service', async () => {
    const key = mac(mac(mac(mac('AWS4s', '20260102'), 'r'), 'svc'), 'aws4_request');
    expect(await signString('text', 's', { day: '20260102', region: 'r', service: 'svc' })).toBe(
      mac(key, 'text').toString('hex'),
    );
  });
});
