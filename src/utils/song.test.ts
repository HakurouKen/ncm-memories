import { describe, it, expect } from 'vitest';
import { fetchSongInfo, fetchLyric } from './song';

describe('fetchSongInfo', () => {
  it('should fetch song info by id', async () => {
    const info = await fetchSongInfo('1824020873');

    expect(info.id).toBe('1824020873');
    expect(info.title).toBe('Beautiful World (Da Capo Version)');
    expect(info.artists).toContain('宇多田ヒカル');
    expect(info.album).toBe('One Last Kiss');
    expect(info.cover).toBeTruthy();
    expect(info.pubDate).toBeTruthy();
  });

  it('should throw error for invalid song id', async () => {
    await expect(fetchSongInfo('0')).rejects.toThrow('未找到歌曲信息');
  });
});

describe('fetchLyric', () => {
  it('should fetch lyric by id', async () => {
    const lyric = await fetchLyric('1824020873');

    expect(lyric).not.toBeNull();
    expect(lyric!.lyric).toContain('[');
    expect(lyric!.lyric.length).toBeGreaterThan(100);
  });

  it('should fetch lyric with translation when available', async () => {
    const lyric = await fetchLyric('186016');

    expect(lyric).not.toBeNull();
    expect(lyric!.lyric).toBeTruthy();
  });

  it('should return null for invalid song id', async () => {
    const lyric = await fetchLyric('9999999999999');

    expect(lyric).toBeNull();
  });
});
