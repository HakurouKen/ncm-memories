import { describe, it, expect } from 'vitest';
import { encryptWeapi, type WeapiParams } from './crypto';

describe('encryptWeapi', () => {
  it('should return params and encSecKey', () => {
    const data = { id: 12345 };
    const result = encryptWeapi(data);

    expect(result).toHaveProperty('params');
    expect(result).toHaveProperty('encSecKey');
    expect(typeof result.params).toBe('string');
    expect(typeof result.encSecKey).toBe('string');
  });

  it('should return base64 encoded params', () => {
    const data = { test: 'value' };
    const result = encryptWeapi(data);

    expect(() => Buffer.from(result.params, 'base64')).not.toThrow();
  });

  it('should return 256-char hex encSecKey', () => {
    const data = { foo: 'bar' };
    const result = encryptWeapi(data);

    expect(result.encSecKey).toMatch(/^[0-9a-f]{256}$/);
  });

  it('should produce different encSecKey for each call (random secKey)', () => {
    const data = { same: 'data' };
    const results: WeapiParams[] = [];

    for (let i = 0; i < 5; i++) {
      results.push(encryptWeapi(data));
    }

    const uniqueKeys = new Set(results.map((r) => r.encSecKey));
    expect(uniqueKeys.size).toBe(5);
  });

  it('should handle empty object', () => {
    const data = {};
    const result = encryptWeapi(data);

    expect(result.params).toBeTruthy();
    expect(result.encSecKey).toBeTruthy();
  });

  it('should handle nested objects', () => {
    const data = {
      outer: {
        inner: {
          deep: 'value',
        },
      },
      array: [1, 2, 3],
    };
    const result = encryptWeapi(data);

    expect(result.params).toBeTruthy();
    expect(result.encSecKey).toBeTruthy();
  });

  it('should handle unicode characters', () => {
    const data = {
      chinese: '中文测试',
      emoji: '🎵🎶',
      japanese: 'テスト',
    };
    const result = encryptWeapi(data);

    expect(result.params).toBeTruthy();
    expect(result.encSecKey).toBeTruthy();
  });
});
