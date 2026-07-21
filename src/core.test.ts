import cp from 'node:child_process';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { detectAudioFormat, decryptCacheFile, getDefaultOutputDir, processFile } from './core';

interface ProcessFixture {
  cachePath: string;
  outputDir: string;
}

async function withProcessFixture(
  songId: string,
  run: (fixture: ProcessFixture) => Promise<void>,
): Promise<void> {
  const testDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ncm-memories-test-'));
  const cachePath = path.join(testDir, `${songId}-_-_320-_-_abc.uc!`);
  const outputDir = path.join(testDir, 'output');

  try {
    const mp3Header = Buffer.from([0x49, 0x44, 0x33]);
    const encrypted = Buffer.from(mp3Header.map((byte) => byte ^ 0xa3));
    await fsp.writeFile(cachePath, encrypted);
    await run({ cachePath, outputDir });
  } finally {
    await fsp.rm(testDir, { recursive: true, force: true });
  }
}

describe('core', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses the Music directory on macOS by default', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('darwin');
    vi.spyOn(os, 'homedir').mockReturnValue('/Users/alice');

    expect(getDefaultOutputDir()).toBe('/Users/alice/Music/NCM Memories');
  });

  it('uses the configured Music directory on Windows by default', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
    vi.spyOn(os, 'homedir').mockReturnValue('C:\\Users\\Alice');
    vi.spyOn(cp, 'execFileSync').mockReturnValue('D:\\Media\\Music\r\n');

    expect(getDefaultOutputDir()).toBe('D:\\Media\\Music\\NCM Memories');
  });

  it('falls back to the home Music directory when Windows lookup fails', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('win32');
    vi.spyOn(os, 'homedir').mockReturnValue('C:\\Users\\Alice');
    vi.spyOn(cp, 'execFileSync').mockImplementation(() => {
      throw new Error('PowerShell 不可用');
    });

    expect(getDefaultOutputDir()).toBe('C:\\Users\\Alice\\Music\\NCM Memories');
  });

  it('uses the configured Music directory on Linux by default', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
    vi.spyOn(os, 'homedir').mockReturnValue('/home/alice');
    vi.spyOn(cp, 'execFileSync').mockReturnValue('/mnt/media/Music\n');

    expect(getDefaultOutputDir()).toBe('/mnt/media/Music/NCM Memories');
  });

  it('falls back to the home Music directory when Linux lookup fails', () => {
    vi.spyOn(process, 'platform', 'get').mockReturnValue('linux');
    vi.spyOn(os, 'homedir').mockReturnValue('/home/alice');
    vi.spyOn(cp, 'execFileSync').mockImplementation(() => {
      throw new Error('xdg-user-dir 不可用');
    });

    expect(getDefaultOutputDir()).toBe('/home/alice/Music/NCM Memories');
  });

  it('detects MP3 format', () => {
    expect(detectAudioFormat(Buffer.from([0x49, 0x44, 0x33]))).toBe('mp3');
    expect(detectAudioFormat(Buffer.from([0xff, 0xfb, 0x00]))).toBe('mp3');
  });

  it('detects FLAC format', () => {
    expect(detectAudioFormat(Buffer.from([0x66, 0x4c, 0x61, 0x43]))).toBe('flac');
  });

  it('detects M4A format', () => {
    expect(detectAudioFormat(Buffer.from([0x00, 0x00, 0x00, 0x00, 0x66, 0x74, 0x79, 0x70]))).toBe(
      'm4a',
    );
  });

  it('decrypts cache file', async () => {
    const testDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ncm-memories-test-'));

    try {
      const mp3Header = Buffer.from([0x49, 0x44, 0x33]);
      const encrypted = Buffer.from(mp3Header.map((byte) => byte ^ 0xa3));
      const cachePath = path.join(testDir, '12345-_-_320-_-_abc.uc!');
      await fsp.writeFile(cachePath, encrypted);

      const result = await decryptCacheFile(cachePath);
      expect(result.songId).toBe('12345');
      expect(result.bitrate).toBe('320');
      expect(result.data.slice(0, 3).toString()).toBe('ID3');
    } finally {
      await fsp.rm(testDir, { recursive: true, force: true });
    }
  });

  it('reports metadata lookup failures with song and error context', async () => {
    await withProcessFixture('12345', async ({ cachePath, outputDir }) => {
      const warnings: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi.fn().mockRejectedValue(new Error('请求失败', { cause: new Error('连接超时') })),
      );

      const result = await processFile(cachePath, {
        outputDir,
        processed: new Set(),
        onWarning: (message) => warnings.push(message),
      });

      expect(result.ok).toBe(true);
      expect(warnings).toEqual([
        `获取歌曲信息失败: 歌曲 ID=12345; 缓存=${cachePath}; 原因=Error: 请求失败; 原因链=Error: 连接超时; 将使用 Unknown 占位元数据`,
      ]);
    });
  });

  it('reports HTTP response context when the song page cannot be parsed', async () => {
    await withProcessFixture('67890', async ({ cachePath, outputDir }) => {
      const warnings: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce({
            ok: true,
            status: 200,
            statusText: 'OK',
            url: 'https://music.163.com/song?id=67890',
            headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
            text: () => Promise.resolve('<html>challenge</html>'),
          } as Response)
          .mockRejectedValueOnce(new Error('歌词请求失败')),
      );

      await processFile(cachePath, {
        outputDir,
        processed: new Set(),
        onWarning: (message) => warnings.push(message),
      });

      expect(warnings).toEqual([
        `获取歌曲信息失败: 歌曲 ID=67890; 缓存=${cachePath}; 原因=Error: 歌曲信息页面解析失败: 歌曲 ID=67890; HTTP=200 OK; content-type="text/html; charset=utf-8"; URL=https://music.163.com/song?id=67890; 响应长度=22 字节; 未找到歌曲信息区域 .cnt; 将使用 Unknown 占位元数据`,
      ]);
    });
  });

  it('reports missing required song fields when the page structure changes', async () => {
    await withProcessFixture('24680', async ({ cachePath, outputDir }) => {
      const warnings: string[] = [];
      vi.stubGlobal(
        'fetch',
        vi
          .fn()
          .mockResolvedValueOnce({
            ok: true,
            status: 200,
            statusText: 'OK',
            url: 'https://music.163.com/song?id=24680',
            headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
            text: () =>
              Promise.resolve('<div class="cnt"><div class="tit"><em>Test</em></div></div>'),
          } as Response)
          .mockRejectedValueOnce(new Error('歌词请求失败')),
      );

      await processFile(cachePath, {
        outputDir,
        processed: new Set(),
        onWarning: (message) => warnings.push(message),
      });

      expect(warnings).toEqual([
        expect.stringContaining('缺少必要字段: 歌手选择器 p.des:first a.s-fc7/span.s-fc7'),
      ]);
    });
  });
});
