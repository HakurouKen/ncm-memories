import childProcess from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import {
  fetchSongInfo,
  fetchLyrics,
  mergeLyrics,
  lrcToPlainText,
  saveLyrics,
  writeId3Tags,
  type SongInfo,
} from "./api";

/** Supported audio formats for cache files */
export type AudioFormat = "mp3" | "flac" | "m4a";

/** Result of decrypting a cache file */
export interface DecryptedFile {
  /** NetEase song ID extracted from filename */
  songId: string;
  /** Audio bitrate extracted from filename */
  bitrate: string;
  /** Decrypted audio data */
  data: Buffer;
}

const XOR_KEY = 0xa3;

/**
 * Detects the audio format from raw audio data by checking magic bytes.
 *
 * @param data - Raw audio buffer to analyze
 * @returns Detected audio format ('mp3', 'flac', or 'm4a')
 *
 * @example
 * ```ts
 * const format = detectAudioFormat(audioBuffer);
 * // Returns 'mp3' for ID3 header (0x49 0x44 0x33)
 * // Returns 'flac' for fLaC header (0x66 0x4C 0x61 0x43)
 * // Returns 'm4a' for ftyp at offset 4
 * ```
 */
export function detectAudioFormat(data: Buffer): AudioFormat {
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) return "mp3";
  if (data[0] === 0xff && [0xfa, 0xfb, 0xf2, 0xf3].includes(data[1])) return "mp3";
  if (data[0] === 0x66 && data[1] === 0x4c && data[2] === 0x61 && data[3] === 0x43) return "flac";
  if (data[4] === 0x66 && data[5] === 0x74 && data[6] === 0x79 && data[7] === 0x70) return "m4a";
  return "m4a";
}

/**
 * Decrypts a NetEase Cloud Music cache file (.uc!) using XOR cipher.
 *
 * Cache filenames follow the pattern: `{songId}-_-_{bitrate}-_-_{hash}.uc!`
 *
 * @param filePath - Path to the .uc! cache file
 * @returns Decrypted file data with extracted song ID and bitrate
 * @throws If file cannot be read
 */
export async function decryptCacheFile(filePath: string): Promise<DecryptedFile> {
  const filename = path.basename(filePath, ".uc!");
  const parts = filename.split("-_-_");
  const encryptedData = await fsp.readFile(filePath);
  const data = Buffer.from(encryptedData.map((b: number) => b ^ XOR_KEY));
  return {
    songId: parts[0] || filename,
    bitrate: parts[1] || "unknown",
    data,
  };
}

/**
 * Converts audio buffer to MP3 format using FFmpeg.
 *
 * If input is already MP3, returns it unchanged. Otherwise spawns FFmpeg
 * with libmp3lame encoder at highest quality (q:a 0).
 *
 * @param inputBuffer - Raw audio data to convert
 * @param inputFormat - Source format ('mp3', 'flac', or 'm4a')
 * @returns MP3 audio buffer
 * @throws If FFmpeg is not installed or conversion fails
 */
export async function convertToMp3(inputBuffer: Buffer, inputFormat: AudioFormat): Promise<Buffer> {
  if (inputFormat === "mp3") return inputBuffer;

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), "ncm-"));
  const inputPath = path.join(tempDir, `input.${inputFormat}`);
  const outputPath = path.join(tempDir, "output.mp3");

  try {
    await fsp.writeFile(inputPath, inputBuffer);
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = childProcess.spawn("ffmpeg", [
        "-i",
        inputPath,
        "-acodec",
        "libmp3lame",
        "-q:a",
        "0",
        "-y",
        outputPath,
      ]);
      ffmpeg.on("close", (code: number) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg failed: ${code}`)),
      );
      ffmpeg.on("error", reject);
    });
    return fs.readFileSync(outputPath);
  } finally {
    await fsp.unlink(inputPath).catch(() => {});
    await fsp.unlink(outputPath).catch(() => {});
    await fsp.rmdir(tempDir).catch(() => {});
  }
}

/** Default cache directories for each platform */
export const CACHE_DIRS: Record<string, string> = {
  darwin: path.join(
    os.homedir(),
    "Library/Containers/com.netease.163music/Data/Caches/online_play_cache",
  ),
  win32: path.join(os.homedir(), "AppData/Local/Netease/CloudMusic/Cache/Cache"),
  linux: path.join(os.homedir(), ".cache/netease-cloud-music/CachedSongs"),
};

/** Get platform-specific default cache directory */
export function getDefaultCacheDir(): string {
  return CACHE_DIRS[process.platform] || CACHE_DIRS.linux;
}

/** Sanitize filename by replacing invalid characters */
export function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, "_").trim();
}

/** Check if file exists */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** Result of processing a cache file */
export interface ProcessResult {
  /** Whether processing succeeded */
  ok: boolean;
  /** Output file path (if successful) */
  path?: string;
  /** Whether file was skipped (already exists) */
  skipped?: boolean;
  /** Error message (if failed) */
  error?: string;
}

/** Options for processing cache files */
export interface ProcessOptions {
  /** Output directory for extracted files */
  outputDir: string;
  /** Set of already processed song IDs (to avoid duplicates) */
  processed: Set<string>;
  /** Force overwrite existing files */
  force?: boolean;
}

/**
 * Process a single cache file: decrypt, convert, tag, and save.
 *
 * @param filePath - Path to the .uc! cache file
 * @param options - Processing options
 * @returns Result indicating success/failure/skip status
 */
export async function processFile(
  filePath: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const { outputDir, processed, force = false } = options;

  try {
    const decrypted = await decryptCacheFile(filePath);
    if (processed.has(decrypted.songId)) return { ok: true };

    let info: SongInfo;
    try {
      info = await fetchSongInfo(decrypted.songId);
    } catch {
      info = {
        id: decrypted.songId,
        title: decrypted.songId,
        artists: ["Unknown"],
        album: "Unknown",
        cover: "",
        year: "",
      };
    }

    const artist = info.artists.join(", ");
    const filename = sanitizeFilename(`${artist} - ${info.title}`);
    const outputPath = path.join(outputDir, `${filename}.mp3`);

    if (!force && (await fileExists(outputPath))) {
      processed.add(decrypted.songId);
      return { ok: true, path: outputPath, skipped: true };
    }

    await fsp.mkdir(path.dirname(outputPath), { recursive: true });

    const format = detectAudioFormat(decrypted.data);
    let audio = format !== "mp3" ? await convertToMp3(decrypted.data, format) : decrypted.data;

    const lyrics = await fetchLyrics(decrypted.songId).catch(() => null);
    let cover: Buffer | undefined;
    if (info.cover) {
      try {
        const res = await fetch(info.cover.replace(/\?.*$/, ""));
        if (res.ok) cover = Buffer.from(await res.arrayBuffer());
      } catch {}
    }

    audio = await writeId3Tags(audio, {
      title: info.title,
      artist,
      album: info.album,
      year: info.year,
      cover,
      lyrics: lyrics ? lrcToPlainText(lyrics.original) : undefined,
    });

    await fsp.writeFile(outputPath, audio);

    if (lyrics) {
      const lrcPath = path.join(outputDir, `${filename}.lrc`);
      await saveLyrics(
        lrcPath,
        lyrics.translated ? mergeLyrics(lyrics.original, lyrics.translated) : lyrics.original,
      );
    }

    processed.add(decrypted.songId);
    return { ok: true, path: outputPath };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}
