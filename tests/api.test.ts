import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { fetchSongInfo, mergeLyrics, lrcToPlainText, writeId3Tags } from "../src/api";

describe("api", () => {
  beforeEach(() => vi.stubGlobal("fetch", vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it("fetches song info", async () => {
    vi.mocked(fetch).mockResolvedValueOnce({
      ok: true,
      text: () =>
        Promise.resolve(`
        <div class="cnt"><div class="tit"><em>Test</em></div>
        <p class="des"><a>Artist</a></p><p class="des"><a>Album</a></p></div>
        <div class="cvrwrap"><img data-src="cover.jpg"></div>
      `),
    } as Response);
    const info = await fetchSongInfo("123");
    expect(info.title).toBe("Test");
    expect(info.artists).toEqual(["Artist"]);
  });

  it("merges lyrics", () => {
    const merged = mergeLyrics("[00:01.00]Hello", "[00:01.00]你好");
    expect(merged).toContain("Hello");
    expect(merged).toContain("你好");
  });

  it("converts lrc to plain text", () => {
    expect(lrcToPlainText("[00:01.00]Hello\n[00:02.00]World")).toBe("Hello\nWorld");
  });

  it("writes ID3 tags", async () => {
    const mp3 = Buffer.from([0xff, 0xfb, 0x90, 0x00, ...Array.from({ length: 100 }, () => 0x00)]);
    const result = await writeId3Tags(mp3, { title: "Test", artist: "Artist", album: "Album" });
    expect(result.slice(0, 3).toString()).toBe("ID3");
  });
});
