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

  it('uses song details when the song page returns a JSON error', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ code: 503, message: '服务暂不可用' }))
      .mockResolvedValueOnce(
        Response.json({
          code: 200,
          songs: [
            {
              id: 1490098724,
              name: '虹',
              artists: [{ name: '菅田将暉' }],
              album: {
                name: '虹',
                picUrl: 'https://example.com/cover.jpg',
                publishTime: 1606233600000,
              },
            },
          ],
        }),
      );

    await expect(fetchSongInfo('1490098724')).resolves.toEqual({
      id: '1490098724',
      title: '虹',
      artists: ['菅田将暉'],
      album: '虹',
      cover: 'https://example.com/cover.jpg',
      year: '2020',
    });
    expect(vi.mocked(fetch).mock.calls[1]?.[0]).toBe(
      'https://music.163.com/api/song/detail/?ids=%5B1490098724%5D',
    );
  });

  it('rejects song details for a different ID and retains the page error', async () => {
    vi.mocked(fetch)
      .mockResolvedValueOnce(Response.json({ code: 503 }))
      .mockResolvedValueOnce(
        Response.json({
          code: 200,
          songs: [{ id: 2, name: '其他歌曲', artists: [{ name: '歌手' }] }],
        }),
      );

    await expect(fetchSongInfo('1')).rejects.toMatchObject({
      message: expect.stringContaining('content-type="application/json"'),
      cause: expect.objectContaining({ message: expect.stringContaining('歌曲 ID=1') }),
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
