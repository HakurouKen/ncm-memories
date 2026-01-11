import { describe, it, expect, vi, beforeEach } from 'vitest';
import { run } from './info';

describe('run', () => {
  beforeEach(() => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('should output song info', async () => {
    const logSpy = vi.spyOn(console, 'log');

    await run({ id: '1824020873' });

    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('歌曲:'));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('ID:'));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('歌手:'));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('专辑:'));
  });

  it('should throw error for invalid id', async () => {
    await expect(run({ id: 'invalid' })).rejects.toThrow();
  });
});
