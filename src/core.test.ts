import cp from 'node:child_process';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, it, expect, vi } from 'vitest';
import { detectAudioFormat, decryptCacheFile, getDefaultOutputDir } from './core';

describe('core', () => {
  afterEach(() => vi.restoreAllMocks());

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
});
