import { spawn } from 'node:child_process';
import { writeFile, unlink, mkdtemp, rmdir, readFile } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { join, basename } from 'node:path';
import { tmpdir } from 'node:os';

export type AudioFormat = 'mp3' | 'flac' | 'm4a';

export interface DecryptedFile {
  songId: string;
  bitrate: string;
  data: Buffer;
}

const XOR_KEY = 0xa3;

export function detectAudioFormat(data: Buffer): AudioFormat {
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) return 'mp3';
  if (data[0] === 0xff && [0xfa, 0xfb, 0xf2, 0xf3].includes(data[1])) return 'mp3';
  if (data[0] === 0x66 && data[1] === 0x4c && data[2] === 0x61 && data[3] === 0x43) return 'flac';
  if (data[4] === 0x66 && data[5] === 0x74 && data[6] === 0x79 && data[7] === 0x70) return 'm4a';
  return 'm4a';
}

export async function decryptCacheFile(filePath: string): Promise<DecryptedFile> {
  const filename = basename(filePath, '.uc!');
  const parts = filename.split('-_-_');
  const encryptedData = await readFile(filePath);
  const data = Buffer.from(encryptedData.map(b => b ^ XOR_KEY));
  return {
    songId: parts[0] || filename,
    bitrate: parts[1] || 'unknown',
    data
  };
}

export async function convertToMp3(inputBuffer: Buffer, inputFormat: AudioFormat): Promise<Buffer> {
  if (inputFormat === 'mp3') return inputBuffer;

  const tempDir = await mkdtemp(join(tmpdir(), 'ncm-'));
  const inputPath = join(tempDir, `input.${inputFormat}`);
  const outputPath = join(tempDir, 'output.mp3');

  try {
    await writeFile(inputPath, inputBuffer);
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = spawn('ffmpeg', ['-i', inputPath, '-acodec', 'libmp3lame', '-q:a', '0', '-y', outputPath]);
      ffmpeg.on('close', code => code === 0 ? resolve() : reject(new Error(`ffmpeg failed: ${code}`)));
      ffmpeg.on('error', reject);
    });
    return readFileSync(outputPath);
  } finally {
    await unlink(inputPath).catch(() => {});
    await unlink(outputPath).catch(() => {});
    await rmdir(tempDir).catch(() => {});
  }
}
