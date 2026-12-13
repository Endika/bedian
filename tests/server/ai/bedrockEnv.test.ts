import { describe, expect, test } from 'vitest';
import { readBedrockEnv } from '../../../src/server/ai/bedrockEnv';

const ARN = 'arn:aws:bedrock:eu-south-2:123456789012:application-inference-profile/abc123xyz';
const full: Record<string, string> = {
  AWS_ACCESS_KEY_ID: 'AKIAFAKEFAKEFAKE',
  AWS_SECRET_ACCESS_KEY: 'fake-secret',
  BEDROCK_GM_PROFILE_ARN: ARN,
};
const from = (values: Record<string, string>) => (name: string) => values[name];
const without = (name: string) => {
  const { [name]: _, ...rest } = full;
  return rest;
};

describe('the Bedrock environment', () => {
  test('is null when no variable is set', () => {
    expect(readBedrockEnv(from({}))).toBeNull();
  });

  test('is null when the variables are empty or blank', () => {
    expect(
      readBedrockEnv(
        from({ AWS_ACCESS_KEY_ID: '', AWS_SECRET_ACCESS_KEY: '  ', BEDROCK_GM_PROFILE_ARN: '\n' }),
      ),
    ).toBeNull();
  });

  test('is read with the region of the ARN and no session token', () => {
    expect(readBedrockEnv(from(full))).toStrictEqual({
      region: 'eu-south-2',
      accessKeyId: 'AKIAFAKEFAKEFAKE',
      secretAccessKey: 'fake-secret',
      modelId: ARN,
    });
  });

  test('carries the session token when there is one', () => {
    expect(readBedrockEnv(from({ ...full, AWS_SESSION_TOKEN: 'fake-token' }))).toStrictEqual({
      region: 'eu-south-2',
      accessKeyId: 'AKIAFAKEFAKEFAKE',
      secretAccessKey: 'fake-secret',
      sessionToken: 'fake-token',
      modelId: ARN,
    });
  });

  test('ignores an empty session token', () => {
    expect(readBedrockEnv(from({ ...full, AWS_SESSION_TOKEN: ' ' }))).not.toHaveProperty(
      'sessionToken',
    );
  });

  test('trims the values', () => {
    expect(
      readBedrockEnv(
        from({
          AWS_ACCESS_KEY_ID: ' a ',
          AWS_SECRET_ACCESS_KEY: ' b\n',
          BEDROCK_GM_PROFILE_ARN: ` ${ARN} `,
        }),
      ),
    ).toStrictEqual({ region: 'eu-south-2', accessKeyId: 'a', secretAccessKey: 'b', modelId: ARN });
  });

  test.each(['AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'BEDROCK_GM_PROFILE_ARN'])(
    'throws naming %s when it alone is missing',
    (name) => {
      expect(() => readBedrockEnv(from(without(name)))).toThrow(new Error(`missing ${name}`));
    },
  );

  test('names every variable that is missing', () => {
    expect(() => readBedrockEnv(from({ AWS_ACCESS_KEY_ID: 'a' }))).toThrow(
      new Error('missing AWS_SECRET_ACCESS_KEY, BEDROCK_GM_PROFILE_ARN'),
    );
  });

  test('throws when only the session token is set', () => {
    expect(() => readBedrockEnv(from({ AWS_SESSION_TOKEN: 't' }))).toThrow(
      new Error('missing AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, BEDROCK_GM_PROFILE_ARN'),
    );
  });

  test.each([
    ['a system profile id', 'eu.anthropic.claude-sonnet-4-6'],
    ['another service', 'arn:aws:s3:eu-south-2:123456789012:application-inference-profile/abc'],
    [
      'another partition',
      'arn:aws-cn:bedrock:eu-south-2:123456789012:application-inference-profile/abc',
    ],
    ['no region', 'arn:aws:bedrock::123456789012:application-inference-profile/abc'],
    ['a made-up region', 'arn:aws:bedrock:nowhere:123456789012:application-inference-profile/abc'],
    ['a short account', 'arn:aws:bedrock:eu-south-2:12345678901:application-inference-profile/abc'],
    [
      'a long account',
      'arn:aws:bedrock:eu-south-2:1234567890123:application-inference-profile/abc',
    ],
    [
      'a letter in the account',
      'arn:aws:bedrock:eu-south-2:12345678901a:application-inference-profile/abc',
    ],
    ['a foundation model', 'arn:aws:bedrock:eu-south-2::foundation-model/anthropic.claude'],
    ['another resource', 'arn:aws:bedrock:eu-south-2:123456789012:inference-profile/abc'],
    ['no id', 'arn:aws:bedrock:eu-south-2:123456789012:application-inference-profile/'],
    [
      'a slash in the id',
      'arn:aws:bedrock:eu-south-2:123456789012:application-inference-profile/a/b',
    ],
    ['text before', `x${ARN}`],
    ['text after', `${ARN}\nmore`],
    ['text after on the same line', `${ARN} more`],
  ])('throws, without the value, for %s', (_, arn) => {
    const attempt = () => readBedrockEnv(from({ ...full, BEDROCK_GM_PROFILE_ARN: arn }));
    expect(attempt).toThrow(new Error('malformed BEDROCK_GM_PROFILE_ARN'));
  });
});
