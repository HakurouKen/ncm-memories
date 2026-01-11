import { describe, it, expect, vi } from 'vitest';
import { parsePlayerUrlResponse, withRetry } from './download';

describe('parsePlayerUrlResponse', () => {
  it('should parse valid response with available songs', () => {
    const body = JSON.stringify({
      code: 200,
      data: [
        {
          id: 123,
          url: 'https://example.com/song.mp3',
          type: 'mp3',
          code: 200,
        },
        {
          id: 456,
          url: 'https://example.com/song2.flac',
          type: 'flac',
          code: 200,
        },
      ],
    });

    const result = parsePlayerUrlResponse(body);

    expect(result).toHaveLength(2);
    expect(result[0]).toEqual({
      id: 123,
      url: 'https://example.com/song.mp3',
      type: 'mp3',
      code: 200,
    });
    expect(result[1]).toEqual({
      id: 456,
      url: 'https://example.com/song2.flac',
      type: 'flac',
      code: 200,
    });
  });

  it('should filter out songs with null url', () => {
    const body = JSON.stringify({
      code: 200,
      data: [
        {
          id: 123,
          url: 'https://example.com/song.mp3',
          type: 'mp3',
          code: 200,
        },
        { id: 456, url: null, type: 'mp3', code: 200 },
      ],
    });

    const result = parsePlayerUrlResponse(body);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(123);
  });

  it('should filter out songs with non-200 code', () => {
    const body = JSON.stringify({
      code: 200,
      data: [
        {
          id: 123,
          url: 'https://example.com/song.mp3',
          type: 'mp3',
          code: 200,
        },
        {
          id: 456,
          url: 'https://example.com/song2.mp3',
          type: 'mp3',
          code: -110,
        },
      ],
    });

    const result = parsePlayerUrlResponse(body);

    expect(result).toHaveLength(1);
    expect(result[0].id).toBe(123);
  });

  it('should return empty array for non-200 response code', () => {
    const body = JSON.stringify({
      code: 400,
      data: [
        {
          id: 123,
          url: 'https://example.com/song.mp3',
          type: 'mp3',
          code: 200,
        },
      ],
    });

    const result = parsePlayerUrlResponse(body);

    expect(result).toHaveLength(0);
  });

  it('should return empty array for missing data', () => {
    const body = JSON.stringify({ code: 200 });

    const result = parsePlayerUrlResponse(body);

    expect(result).toHaveLength(0);
  });

  it('should return empty array for invalid JSON', () => {
    const result = parsePlayerUrlResponse('invalid json');

    expect(result).toHaveLength(0);
  });

  it('should return empty array for empty string', () => {
    const result = parsePlayerUrlResponse('');

    expect(result).toHaveLength(0);
  });
});

describe('withRetry', () => {
  it('should return result on first success', async () => {
    const fn = vi.fn().mockResolvedValue('success');

    const result = await withRetry(fn, 3, 10);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('should retry on failure and succeed', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail 1'))
      .mockRejectedValueOnce(new Error('fail 2'))
      .mockResolvedValue('success');

    const result = await withRetry(fn, 3, 10);

    expect(result).toBe('success');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should throw after max retries', async () => {
    const fn = vi.fn().mockRejectedValue(new Error('always fail'));

    await expect(withRetry(fn, 3, 10)).rejects.toThrow('always fail');
    expect(fn).toHaveBeenCalledTimes(3);
  });

  it('should call onRetry callback on each retry', async () => {
    const fn = vi
      .fn()
      .mockRejectedValueOnce(new Error('fail 1'))
      .mockRejectedValueOnce(new Error('fail 2'))
      .mockResolvedValue('success');
    const onRetry = vi.fn();

    await withRetry(fn, 3, 10, onRetry);

    expect(onRetry).toHaveBeenCalledTimes(2);
    expect(onRetry).toHaveBeenNthCalledWith(1, 1, expect.any(Error));
    expect(onRetry).toHaveBeenNthCalledWith(2, 2, expect.any(Error));
  });

  it('should not call onRetry on success', async () => {
    const fn = vi.fn().mockResolvedValue('success');
    const onRetry = vi.fn();

    await withRetry(fn, 3, 10, onRetry);

    expect(onRetry).not.toHaveBeenCalled();
  });

  it('should convert non-Error to Error', async () => {
    const fn = vi.fn().mockRejectedValue('string error');

    await expect(withRetry(fn, 1, 10)).rejects.toThrow('string error');
  });
});
