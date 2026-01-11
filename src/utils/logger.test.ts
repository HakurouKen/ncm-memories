import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createLogger, LogLevel, defaultLogger } from './logger';

describe('defaultLogger', () => {
  it('should have all required methods', () => {
    expect(defaultLogger.trace).toBeInstanceOf(Function);
    expect(defaultLogger.log).toBeInstanceOf(Function);
    expect(defaultLogger.info).toBeInstanceOf(Function);
    expect(defaultLogger.success).toBeInstanceOf(Function);
    expect(defaultLogger.warn).toBeInstanceOf(Function);
    expect(defaultLogger.error).toBeInstanceOf(Function);
  });

  it('should call console methods', () => {
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const infoSpy = vi.spyOn(console, 'info').mockImplementation(() => {});
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    defaultLogger.trace('trace');
    defaultLogger.log('log');
    defaultLogger.info('info');
    defaultLogger.success('success');
    defaultLogger.warn('warn');
    defaultLogger.error('error');

    expect(logSpy).toHaveBeenCalledTimes(3);
    expect(infoSpy).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    logSpy.mockRestore();
    infoSpy.mockRestore();
    warnSpy.mockRestore();
    errorSpy.mockRestore();
  });
});

describe('createLogger', () => {
  let tempDir: string;
  let logFile: string;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ncm-log-test-'));
    logFile = path.join(tempDir, 'test.log');
  });

  afterEach(async () => {
    await new Promise((resolve) => setTimeout(resolve, 100));
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('should create logger with all methods', () => {
    const logger = createLogger({ logFile });

    expect(logger.trace).toBeInstanceOf(Function);
    expect(logger.log).toBeInstanceOf(Function);
    expect(logger.info).toBeInstanceOf(Function);
    expect(logger.success).toBeInstanceOf(Function);
    expect(logger.warn).toBeInstanceOf(Function);
    expect(logger.error).toBeInstanceOf(Function);
  });

  it('should write to log file', async () => {
    const logger = createLogger({ logFile });

    logger.info('test message');

    await new Promise((resolve) => setTimeout(resolve, 50));

    const content = fs.readFileSync(logFile, 'utf-8');
    expect(content).toContain('[INFO] test message');
    expect(content).toMatch(/^\d{4}-\d{2}-\d{2}T/);
  });

  it('should respect log level for console output', () => {
    const logger = createLogger({ logFile, level: LogLevel.ERROR });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    logger.info('should not print');
    logger.warn('should not print');
    logger.error('should print');

    expect(logSpy).toHaveBeenCalledTimes(0);
    expect(errorSpy).toHaveBeenCalledTimes(1);

    logSpy.mockRestore();
    errorSpy.mockRestore();
  });

  it('should always write to file regardless of level', async () => {
    const logger = createLogger({ logFile, level: LogLevel.SILENT });
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});

    logger.trace('trace msg');
    logger.log('log msg');
    logger.info('info msg');
    logger.warn('warn msg');
    logger.error('error msg');

    await new Promise((resolve) => setTimeout(resolve, 50));

    const content = fs.readFileSync(logFile, 'utf-8');
    expect(content).toContain('[TRACE] trace msg');
    expect(content).toContain('[LOG] log msg');
    expect(content).toContain('[INFO] info msg');
    expect(content).toContain('[WARN] warn msg');
    expect(content).toContain('[ERROR] error msg');

    vi.restoreAllMocks();
  });

  it('should use default log level LOG', () => {
    const logger = createLogger({ logFile });
    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => {});

    logger.trace('should not print');
    logger.log('should print');

    expect(logSpy).toHaveBeenCalledTimes(1);

    logSpy.mockRestore();
  });
});

describe('LogLevel', () => {
  it('should have correct order', () => {
    expect(LogLevel.TRACE).toBeLessThan(LogLevel.LOG);
    expect(LogLevel.LOG).toBeLessThan(LogLevel.INFO);
    expect(LogLevel.INFO).toBeLessThan(LogLevel.WARN);
    expect(LogLevel.WARN).toBeLessThan(LogLevel.ERROR);
    expect(LogLevel.ERROR).toBeLessThan(LogLevel.SILENT);
  });
});
