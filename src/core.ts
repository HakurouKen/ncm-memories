import { spawn } from "node:child_process";
import { writeFile, unlink, mkdtemp, rmdir, readFile } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { join, basename } from "node:path";
import { tmpdir } from "node:os";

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
  const filename = basename(filePath, ".uc!");
  const parts = filename.split("-_-_");
  const encryptedData = await readFile(filePath);
  const data = Buffer.from(encryptedData.map((b) => b ^ XOR_KEY));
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

  const tempDir = await mkdtemp(join(tmpdir(), "ncm-"));
  const inputPath = join(tempDir, `input.${inputFormat}`);
  const outputPath = join(tempDir, "output.mp3");

  try {
    await writeFile(inputPath, inputBuffer);
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn("ffmpeg", [
        "-i",
        inputPath,
        "-acodec",
        "libmp3lame",
        "-q:a",
        "0",
        "-y",
        outputPath,
      ]);
      ffmpeg.on("close", (code) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg failed: ${code}`)),
      );
      ffmpeg.on("error", reject);
    });
    return readFileSync(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
    await rmdir(tempDir).catch(() => {});
  }
}
