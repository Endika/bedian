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

  test('carries the session token when there is one', () => {
    expect(readBedrockEnv(from({ ...full, AWS_SESSION_TOKEN: 'fake-token' }))).toStrictEqual({
      region: 'eu-south-2',
      accessKeyId: 'AKIAFAKEFAKEFAKE',
      secretAccessKey: 'fake-secret',
      sessionToken: 'fake-token',
      modelId: ARN,
    });
  });

  test.each(['AWS_ACCESS_KEY_ID'])('throws naming %s when it alone is missing', (name) => {
    expect(() => readBedrockEnv(from(without(name)))).toThrow(new Error(`missing ${name}`));
  });

  test('names every variable that is missing', () => {
    expect(() => readBedrockEnv(from({ AWS_ACCESS_KEY_ID: 'a' }))).toThrow(
      new Error('missing AWS_SECRET_ACCESS_KEY, BEDROCK_GM_PROFILE_ARN'),
    );
  });

  test.each([
    ['a foundation model', 'arn:aws:bedrock:eu-south-2::foundation-model/anthropic.claude'],
  ])('throws, without the value, for %s', (_, arn) => {
    const attempt = () => readBedrockEnv(from({ ...full, BEDROCK_GM_PROFILE_ARN: arn }));
    expect(attempt).toThrow(new Error('malformed BEDROCK_GM_PROFILE_ARN'));
  });
});
