import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchSongInfo, mergeLyrics, lrcToPlainText, writeId3Tags } from './api';

describe('api', () => {
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('fetches song info', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      url: 'https://music.163.com/song?id=123',
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: () =>
        Promise.resolve(`
        <div class="cnt"><div class="tit"><em>Test</em></div>
        <p class="des"><a class="s-fc7">Artist</a></p>
        <p class="des"><a class="s-fc7">Album</a></p></div>
        <div class="cvrwrap"><img data-src="cover.jpg"></div>
      `),
    } as Response);
    const info = await fetchSongInfo('123');
    expect(info.title).toBe('Test');
    expect(info.artists).toEqual(['Artist']);
  });

  it('fetches song info from span elements', async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      status: 200,
      statusText: 'OK',
      url: 'https://music.163.com/song?id=456',
      headers: new Headers({ 'content-type': 'text/html; charset=utf-8' }),
      text: () =>
        Promise.resolve(`
        <div class="cnt"><div class="tit"><em>Span Song</em></div>
        <p class="des">歌手：<span title="Artist One / Artist Two">
          <span class="s-fc7">Artist One</span> / <span class="s-fc7">Artist Two</span>
        </span></p>
        <p class="des">所属专辑：<span title="Span Album">
          <span class="s-fc7">Span Album</span>
        </span></p></div>
      `),
    } as Response);

    const info = await fetchSongInfo('456');

    expect(info).toMatchObject({
      artists: ['Artist One', 'Artist Two'],
      album: 'Span Album',
    });
  });

  it('merges lyrics', () => {
    const merged = mergeLyrics('[00:01.00]Hello', '[00:01.00]你好');
    expect(merged).toContain('Hello');
    expect(merged).toContain('你好');
  });

  it('converts lrc to plain text', () => {
    expect(lrcToPlainText('[00:01.00]Hello\n[00:02.00]World')).toBe('Hello\nWorld');
  });

  it('writes ID3 tags', async () => {
    const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x00, ...Array.from({ length: 100 }, () => 0x00)]);
    const result = await writeId3Tags(mp3, { title: 'Test', artist: 'Artist', album: 'Album' });
    expect(result.slice(0, 3).toString()).toBe('ID3');
  });
});
