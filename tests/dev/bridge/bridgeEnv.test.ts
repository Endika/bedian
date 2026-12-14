import { describe, expect, test } from 'vitest';
import { DEFAULT_PORT, readBridgeEnv } from '../../../src/dev/bridge/bridgeEnv';

const VALUES: Record<string, string> = {
  SUPABASE_URL: 'http://127.0.0.1:54321',
  SUPABASE_ANON_KEY: 'anon',
  SUPABASE_SERVICE_ROLE_KEY: 'service',
  GM_BRIDGE_MODEL: 'claude-code',
};

const read = (over: Record<string, string | undefined> = {}) =>
  readBridgeEnv((name) => ({ ...VALUES, ...over })[name]);

describe('the environment', () => {
  test('is the project, the keys, the model and the default port', () => {
    expect(read()).toStrictEqual({
      url: 'http://127.0.0.1:54321',
      anonKey: 'anon',
      serviceRoleKey: 'service',
      model: 'claude-code',
      port: DEFAULT_PORT,
    });
    expect(DEFAULT_PORT).toBe(8787);
  });

  test('takes an Ollama model by its name, colons and all', () => {
    expect(read({ GM_BRIDGE_MODEL: 'ollama:qwen3:4b-instruct' }).model).toBe(
      'ollama:qwen3:4b-instruct',
    );
  });

  test('takes the port when it is set, 0 for any free one included', () => {
    expect(read({ GM_BRIDGE_PORT: '9000' }).port).toBe(9000);
    expect(read({ GM_BRIDGE_PORT: '0' }).port).toBe(0);
    expect(read({ GM_BRIDGE_PORT: '65535' }).port).toBe(65_535);
    expect(read({ GM_BRIDGE_PORT: '' }).port).toBe(DEFAULT_PORT);
  });

  test('names every variable that is missing and never a value', () => {
    expect(() => read({ SUPABASE_URL: undefined, SUPABASE_SERVICE_ROLE_KEY: '' })).toThrow(
      new Error('missing SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY'),
    );
    expect(() => read({ SUPABASE_ANON_KEY: undefined })).toThrow(
      new Error('missing SUPABASE_ANON_KEY'),
    );
    expect(() => read({ GM_BRIDGE_MODEL: undefined })).toThrow(
      new Error('missing GM_BRIDGE_MODEL'),
    );
    expect(() => read({ GM_BRIDGE_MODEL: '' })).toThrow(new Error('missing GM_BRIDGE_MODEL'));
  });

  test.each([
    ['another one', 'gpt'],
    ['ollama without a model', 'ollama:'],
    ['claude-code with more', 'claude-code-2'],
    ['a prefix', 'xollama:a'],
  ])('refuses a model that is %s', (_, model) => {
    expect(() => read({ GM_BRIDGE_MODEL: model })).toThrow(
      new Error('GM_BRIDGE_MODEL must be claude-code or ollama:<model>'),
    );
  });

  test.each(['abc', '1.5', '-1', '65536', '8787x'])('refuses the port %s', (port) => {
    expect(() => read({ GM_BRIDGE_PORT: port })).toThrow(
      new Error('GM_BRIDGE_PORT must be a port number'),
    );
  });
});
