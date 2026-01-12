import fs from 'node:fs';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { getPidFilePath, PID_FILE } from './run';

vi.mock('./run', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./run')>();
  return {
    ...actual,
    getPidFilePath: vi.fn(() => `/tmp/test-${process.pid}-${PID_FILE}`),
  };
});

describe('stop', () => {
  const getTestPidPath = () => `/tmp/test-${process.pid}-${PID_FILE}`;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    try {
      fs.unlinkSync(getTestPidPath());
    } catch {
      /* ignore */
    }
  });

  it('should report when PID file does not exist', async () => {
    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const { run } = await import('./stop');
    await run();

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('代理服务器未在运行')
    );
    consoleSpy.mockRestore();
  });

  it('should clean up stale PID file when process does not exist', async () => {
    const testPidPath = getTestPidPath();
    fs.writeFileSync(testPidPath, '99999999', 'utf-8');

    const consoleSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    const { run } = await import('./stop');
    await run();

    expect(consoleSpy).toHaveBeenCalledWith(
      expect.stringContaining('PID 99999999 不存在')
    );
    expect(fs.existsSync(testPidPath)).toBe(false);
    consoleSpy.mockRestore();
  });

  it('should return correct PID file path', () => {
    expect(getPidFilePath()).toBe(getTestPidPath());
  });
});
