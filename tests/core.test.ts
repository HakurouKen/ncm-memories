import { describe, it, expect } from "vitest";
import { detectAudioFormat, decryptCacheFile } from "../src/core";
import { writeFile, mkdir, rm } from "node:fs/promises";
import { join } from "node:path";

describe("core", () => {
  it("detects MP3 format", () => {
    expect(detectAudioFormat(Buffer.from([0x49, 0x44, 0x33]))).toBe("mp3");
    expect(detectAudioFormat(Buffer.from([0xff, 0xfb, 0x00]))).toBe("mp3");
  });

  it("detects FLAC format", () => {
    expect(detectAudioFormat(Buffer.from([0x66, 0x4c, 0x61, 0x43]))).toBe("flac");
  });

  it("detects M4A format", () => {
    expect(detectAudioFormat(Buffer.from([0x00, 0x00, 0x00, 0x00, 0x66, 0x74, 0x79, 0x70]))).toBe(
      "m4a",
    );
  });

  it("decrypts cache file", async () => {
    const testDir = "./tests/fixtures";
    await mkdir(testDir, { recursive: true });
    const mp3Header = Buffer.from([0x49, 0x44, 0x33]);
    const encrypted = Buffer.from(mp3Header.map((b) => b ^ 0xa3));
    const path = join(testDir, "12345-_-_320-_-_abc.uc!");
    await writeFile(path, encrypted);

    const result = await decryptCacheFile(path);
    expect(result.songId).toBe("12345");
    expect(result.bitrate).toBe("320");
    expect(result.data.slice(0, 3).toString()).toBe("ID3");

    await rm(testDir, { recursive: true, force: true });
  });
});
