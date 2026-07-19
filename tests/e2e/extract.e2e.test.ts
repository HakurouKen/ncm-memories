import cp from 'node:child_process';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import NodeID3 from 'node-id3';
import { beforeAll, describe, expect, it } from 'vitest';
import { getDefaultCacheDir } from '../../src/core';

const PROJECT_ROOT = process.cwd();
const CLI_PATH = path.join(PROJECT_ROOT, 'dist/cli.mjs');
const LIVE_CACHE_DIR = path.join(PROJECT_ROOT, 'tests/fixtures/live-cache');
const IDLE_TIMEOUT_MS = 60_000;

interface CommandResult {
  code: number | null;
  signal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
}

interface CacheDirectoryState {
  exists: boolean;
  files: string[];
}

interface ExtractOutput {
  outputDir: string;
  result: CommandResult;
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return error instanceof Error;
}

async function inspectCacheDirectory(cacheDir: string): Promise<CacheDirectoryState> {
  try {
    const entries = await fsp.readdir(cacheDir, { withFileTypes: true });
    const files = entries
      .filter((entry) => entry.name.endsWith('.uc!') && (entry.isFile() || entry.isSymbolicLink()))
      .map((entry) => path.join(cacheDir, entry.name))
      .sort();
    return { exists: true, files };
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return { exists: false, files: [] };
    throw error;
  }
}

async function findNestedCacheFiles(cacheDir: string): Promise<string[]> {
  const nestedFiles: string[] = [];

  const visit = async (currentDir: string): Promise<void> => {
    const entries = await fsp.readdir(currentDir, { withFileTypes: true });
    await Promise.all(
      entries.map(async (entry) => {
        const entryPath = path.join(currentDir, entry.name);
        if (entry.isDirectory()) {
          await visit(entryPath);
        } else if (entry.name.endsWith('.uc!') && (entry.isFile() || entry.isSymbolicLink())) {
          nestedFiles.push(entryPath);
        }
      }),
    );
  };

  const entries = await fsp.readdir(cacheDir, { withFileTypes: true });
  await Promise.all(
    entries
      .filter((entry) => entry.isDirectory())
      .map((entry) => visit(path.join(cacheDir, entry.name))),
  );
  return nestedFiles.sort();
}

function getSongId(filePath: string): string {
  const filename = path.basename(filePath, '.uc!');
  return filename.split('-_-_')[0] || filename;
}

function formatCommandResult(result: CommandResult): string {
  return [
    `退出码: ${result.code ?? 'null'}`,
    `信号: ${result.signal ?? '无'}`,
    `stdout:\n${result.stdout || '(空)'}`,
    `stderr:\n${result.stderr || '(空)'}`,
  ].join('\n');
}

async function runCommand(command: string, args: string[]): Promise<CommandResult> {
  return new Promise((resolve, reject) => {
    const child = cp.spawn(command, args, {
      cwd: PROJECT_ROOT,
      env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    let stdout = '';
    let stderr = '';
    let idleTimer: NodeJS.Timeout;
    let forceKillTimer: NodeJS.Timeout | undefined;
    let timedOut = false;
    let settled = false;

    const clearTimers = () => {
      clearTimeout(idleTimer);
      if (forceKillTimer) clearTimeout(forceKillTimer);
    };

    const resetIdleTimer = () => {
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        timedOut = true;
        child.kill('SIGTERM');
        forceKillTimer = setTimeout(() => child.kill('SIGKILL'), 5_000);
      }, IDLE_TIMEOUT_MS);
    };

    resetIdleTimer();
    child.stdout.setEncoding('utf8');
    child.stderr.setEncoding('utf8');
    child.stdout.on('data', (chunk: string) => {
      stdout += chunk;
      resetIdleTimer();
    });
    child.stderr.on('data', (chunk: string) => {
      stderr += chunk;
    });
    child.once('error', (error) => {
      if (settled) return;
      settled = true;
      clearTimers();
      reject(new Error(`无法启动命令 ${command}: ${error.message}`));
    });
    child.once('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimers();
      const result = { code, signal, stdout, stderr };
      if (timedOut) {
        reject(
          new Error(
            `命令连续 ${IDLE_TIMEOUT_MS / 1_000} 秒没有 stdout 输出\n${formatCommandResult(result)}`,
          ),
        );
        return;
      }
      resolve(result);
    });
  });
}

async function runExtract(cacheDir: string | undefined, outputDir: string): Promise<CommandResult> {
  const args = [CLI_PATH, 'extract'];
  if (cacheDir) args.push('--cache', cacheDir);
  args.push('--output', outputDir);
  return runCommand(process.execPath, args);
}

async function withTemporaryExtractOutput(
  cacheDir: string | undefined,
  verify: (output: ExtractOutput) => Promise<void>,
): Promise<void> {
  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ncm-memories-e2e-'));
  const outputDir = path.join(tempDir, 'output');

  try {
    const result = await runExtract(cacheDir, outputDir);
    await verify({ outputDir, result });
  } finally {
    await fsp.rm(tempDir, { recursive: true, force: true });
  }
}

async function listOutputFiles(outputDir: string, extension: string): Promise<string[]> {
  try {
    const entries = await fsp.readdir(outputDir, { withFileTypes: true });
    return entries
      .filter((entry) => entry.isFile() && entry.name.endsWith(extension))
      .map((entry) => path.join(outputDir, entry.name))
      .sort();
  } catch (error) {
    if (isNodeError(error) && error.code === 'ENOENT') return [];
    throw error;
  }
}

async function expectPlayableMp3(filePath: string, diagnostics: string): Promise<void> {
  const stat = await fsp.stat(filePath);
  expect(stat.size, `${path.basename(filePath)} 为空\n${diagnostics}`).toBeGreaterThan(0);

  const probe = await runCommand('ffprobe', [
    '-v',
    'error',
    '-show_entries',
    'format=format_name',
    '-of',
    'default=noprint_wrappers=1:nokey=1',
    filePath,
  ]);
  expect(
    probe.code,
    `ffprobe 无法读取 ${path.basename(filePath)}\n${formatCommandResult(probe)}`,
  ).toBe(0);
  expect(probe.stdout.trim().split(',')).toContain('mp3');
}

function expectBasicId3(filePath: string): NodeID3.Tags {
  const tags = NodeID3.read(filePath);
  expect(Boolean(tags.title?.trim()), `${path.basename(filePath)} 缺少 title`).toBe(true);
  expect(Boolean(tags.artist?.trim()), `${path.basename(filePath)} 缺少 artist`).toBe(true);
  expect(Boolean(tags.album?.trim()), `${path.basename(filePath)} 缺少 album`).toBe(true);
  return tags;
}

function expectLiveId3(filePath: string): void {
  const tags = expectBasicId3(filePath);
  expect(tags.artist?.trim(), `${path.basename(filePath)} 使用了降级 artist`).not.toBe('Unknown');
  expect(tags.album?.trim(), `${path.basename(filePath)} 使用了降级 album`).not.toBe('Unknown');
  expect(
    typeof tags.image === 'object' && tags.image.imageBuffer.length > 0,
    `${path.basename(filePath)} 缺少封面`,
  ).toBe(true);
  expect(
    Boolean(tags.unsynchronisedLyrics?.text.trim()),
    `${path.basename(filePath)} 缺少内嵌歌词`,
  ).toBe(true);
}

async function expectNonEmptyLyrics(filePath: string): Promise<void> {
  const content = await fsp.readFile(filePath, 'utf8');
  expect(Boolean(content.trim()), `${path.basename(filePath)} 为空`).toBe(true);
}

beforeAll(async () => {
  for (const command of ['ffmpeg', 'ffprobe']) {
    // 顺序检查可让错误信息准确指出缺失的外部命令
    // oxlint-disable-next-line no-await-in-loop
    const result = await runCommand(command, ['-version']);
    expect(result.code, `无法使用 ${command}\n${formatCommandResult(result)}`).toBe(0);
  }
});

describe('extract CLI 在线 E2E', () => {
  it('从真实缓存目录批量生成可播放且具有基础标签的 MP3', async (context) => {
    const configuredCacheDir = process.env.NCM_E2E_CACHE_DIR?.trim();
    const cacheDir = configuredCacheDir ? path.resolve(configuredCacheDir) : getDefaultCacheDir();
    const cache = await inspectCacheDirectory(cacheDir);

    if (!configuredCacheDir && (!cache.exists || cache.files.length === 0)) {
      context.skip(`默认缓存目录不存在或没有 .uc! 文件: ${cacheDir}`);
    }
    expect(cache.exists, `NCM_E2E_CACHE_DIR 不存在: ${cacheDir}`).toBe(true);
    expect(cache.files.length, `NCM_E2E_CACHE_DIR 没有 .uc! 文件: ${cacheDir}`).toBeGreaterThan(0);

    await withTemporaryExtractOutput(
      configuredCacheDir ? cacheDir : undefined,
      async ({ outputDir, result }) => {
        const mp3Files = await listOutputFiles(outputDir, '.mp3');
        const expectedCount = new Set(cache.files.map(getSongId)).size;
        const diagnostics = formatCommandResult(result);

        expect(mp3Files.length, `生成的 MP3 数量应等于不同歌曲 ID 的数量\n${diagnostics}`).toBe(
          expectedCount,
        );
        for (const mp3File of mp3Files) {
          // 顺序检查便于将错误准确归因到具体输出文件
          // oxlint-disable-next-line no-await-in-loop
          await expectPlayableMp3(mp3File, diagnostics);
          expectBasicId3(mp3File);
        }
      },
    );
  });

  it('从 live-cache 批量生成带完整在线信息的 MP3 和歌词', { retry: 1 }, async (context) => {
    const cache = await inspectCacheDirectory(LIVE_CACHE_DIR);
    if (!cache.exists) {
      context.skip(`在线金丝雀目录不存在或没有 .uc! 文件: ${LIVE_CACHE_DIR}`);
    }

    const nestedFiles = await findNestedCacheFiles(LIVE_CACHE_DIR);
    expect(
      nestedFiles.map((filePath) => path.relative(LIVE_CACHE_DIR, filePath)),
      'live-cache 只允许在目录顶层放置 .uc! 文件',
    ).toEqual([]);
    if (cache.files.length === 0) {
      context.skip(`在线金丝雀目录不存在或没有 .uc! 文件: ${LIVE_CACHE_DIR}`);
    }

    await withTemporaryExtractOutput(LIVE_CACHE_DIR, async ({ outputDir, result }) => {
      const mp3Files = await listOutputFiles(outputDir, '.mp3');
      const lrcFiles = await listOutputFiles(outputDir, '.lrc');
      const diagnostics = formatCommandResult(result);

      expect(mp3Files.length, `每个 live-cache 输入都应生成 MP3\n${diagnostics}`).toBe(
        cache.files.length,
      );
      expect(lrcFiles.length, `每个 live-cache 输入都应生成 LRC\n${diagnostics}`).toBe(
        cache.files.length,
      );

      const lrcBasenames = new Set(
        lrcFiles.map((filePath) => path.basename(filePath, path.extname(filePath))),
      );
      for (const mp3File of mp3Files) {
        const basename = path.basename(mp3File, path.extname(mp3File));
        expect(lrcBasenames.has(basename), `${basename} 没有对应的 LRC`).toBe(true);
        // 顺序检查便于将错误准确归因到具体输出文件
        // oxlint-disable-next-line no-await-in-loop
        await expectPlayableMp3(mp3File, diagnostics);
        expectLiveId3(mp3File);
      }
      for (const lrcFile of lrcFiles) {
        // 顺序检查便于将错误准确归因到具体输出文件
        // oxlint-disable-next-line no-await-in-loop
        await expectNonEmptyLyrics(lrcFile);
      }
    });
  });
});
