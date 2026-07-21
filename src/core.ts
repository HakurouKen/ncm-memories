import cp from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {
  fetchSongInfo,
  fetchLyrics,
  mergeLyrics,
  lrcToPlainText,
  saveLyrics,
  writeId3Tags,
  type SongInfo,
} from './api';

/** 支持的音频格式 */
export type AudioFormat = 'mp3' | 'flac' | 'm4a';

/** 解密后的缓存文件 */
export interface DecryptedFile {
  /** 从文件名提取的歌曲 ID */
  songId: string;
  /** 从文件名提取的音频比特率 */
  bitrate: string;
  /** 解密后的音频数据 */
  data: Buffer;
}

const XOR_KEY = 0xa3;
const DEFAULT_OUTPUT_DIRNAME = 'NCM Memories';

/** 通过检查文件头魔数检测音频格式 */
export function detectAudioFormat(data: Buffer): AudioFormat {
  if (data[0] === 0x49 && data[1] === 0x44 && data[2] === 0x33) return 'mp3';
  if (data[0] === 0xff && [0xfa, 0xfb, 0xf2, 0xf3].includes(data[1])) return 'mp3';
  if (data[0] === 0x66 && data[1] === 0x4c && data[2] === 0x61 && data[3] === 0x43) return 'flac';
  if (data[4] === 0x66 && data[5] === 0x74 && data[6] === 0x79 && data[7] === 0x70) return 'm4a';
  return 'm4a';
}

/** 使用 XOR 解密网易云音乐缓存文件 (.uc!) */
export async function decryptCacheFile(filePath: string): Promise<DecryptedFile> {
  const filename = path.basename(filePath, '.uc!');
  const parts = filename.split('-_-_');
  const encryptedData = await fsp.readFile(filePath);
  const data = Buffer.from(encryptedData.map((b: number) => b ^ XOR_KEY));
  return {
    songId: parts[0] || filename,
    bitrate: parts[1] || 'unknown',
    data,
  };
}

/** 使用 FFmpeg 将音频转换为 MP3 格式 */
export async function convertToMp3(inputBuffer: Buffer, inputFormat: AudioFormat): Promise<Buffer> {
  if (inputFormat === 'mp3') return inputBuffer;

  const tempDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ncm-'));
  const inputPath = path.join(tempDir, `input.${inputFormat}`);
  const outputPath = path.join(tempDir, 'output.mp3');

  try {
    await fsp.writeFile(inputPath, inputBuffer);
    await new Promise<void>((resolve, reject) => {
      const ffmpeg = cp.spawn('ffmpeg', [
        '-i',
        inputPath,
        '-acodec',
        'libmp3lame',
        '-q:a',
        '0',
        '-y',
        outputPath,
      ]);
      ffmpeg.on('close', (code: number) =>
        code === 0 ? resolve() : reject(new Error(`ffmpeg 转换失败: ${code}`)),
      );
      ffmpeg.on('error', reject);
    });
    return fs.readFileSync(outputPath);
  } finally {
    await fsp.unlink(inputPath).catch(() => {});
    await fsp.unlink(outputPath).catch(() => {});
    await fsp.rmdir(tempDir).catch(() => {});
  }
}

/** 各平台默认缓存目录 */
export const CACHE_DIRS: Record<string, string> = {
  darwin: path.join(
    os.homedir(),
    'Library/Containers/com.netease.163music/Data/Caches/online_play_cache',
  ),
  win32: path.join(os.homedir(), 'AppData/Local/Netease/CloudMusic/Cache/Cache'),
  linux: path.join(os.homedir(), '.cache/netease-cloud-music/CachedSongs'),
};

/** 获取当前平台的默认缓存目录 */
export function getDefaultCacheDir(): string {
  return CACHE_DIRS[process.platform] || CACHE_DIRS.linux;
}

/** 获取当前平台的默认输出目录 */
export function getDefaultOutputDir(): string {
  if (process.platform === 'win32') {
    let musicDir = path.win32.join(os.homedir(), 'Music');
    try {
      const resolved = cp
        .execFileSync(
          'powershell.exe',
          [
            '-NoProfile',
            '-NonInteractive',
            '-Command',
            '[Environment]::GetFolderPath([Environment+SpecialFolder]::MyMusic)',
          ],
          { encoding: 'utf8', windowsHide: true },
        )
        .trim();
      if (resolved) musicDir = resolved;
    } catch {}
    return path.win32.join(musicDir, DEFAULT_OUTPUT_DIRNAME);
  }

  if (process.platform === 'linux') {
    let musicDir = path.join(os.homedir(), 'Music');
    try {
      const resolved = cp
        .execFileSync('xdg-user-dir', ['MUSIC'], {
          encoding: 'utf8',
          stdio: ['ignore', 'pipe', 'ignore'],
        })
        .trim();
      if (resolved) musicDir = resolved;
    } catch {}
    return path.join(musicDir, DEFAULT_OUTPUT_DIRNAME);
  }

  return path.join(os.homedir(), 'Music', DEFAULT_OUTPUT_DIRNAME);
}

/** 清理文件名中的非法字符 */
export function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').trim();
}

/** 检查文件是否存在 */
async function fileExists(filePath: string): Promise<boolean> {
  try {
    await fsp.access(filePath);
    return true;
  } catch {
    return false;
  }
}

/** 处理缓存文件的结果 */
export interface ProcessResult {
  /** 是否成功 */
  ok: boolean;
  /** 输出文件路径（成功时） */
  path?: string;
  /** 是否跳过（文件已存在） */
  skipped?: boolean;
  /** 错误信息（失败时） */
  error?: string;
}

/** 处理缓存文件的选项 */
export interface ProcessOptions {
  /** 输出目录 */
  outputDir: string;
  /** 已处理的歌曲 ID 集合（避免重复） */
  processed: Set<string>;
  /** 强制覆盖已存在的文件 */
  force?: boolean;
  /** 记录不阻断处理流程的诊断警告 */
  onWarning?: (message: string) => void;
}

/** 格式化异常及其 cause 链，避免丢失底层网络错误 */
function formatError(error: unknown): string {
  const describe = (value: unknown): string =>
    value instanceof Error ? `${value.name}: ${value.message}` : String(value);
  const details = [describe(error)];
  let cause = error instanceof Error ? error.cause : undefined;

  while (cause !== undefined) {
    details.push(describe(cause));
    cause = cause instanceof Error ? cause.cause : undefined;
  }

  return details.map((detail, index) => (index === 0 ? detail : `原因链=${detail}`)).join('; ');
}

/** 处理单个缓存文件：解密、转换、打标签、保存 */
export async function processFile(
  filePath: string,
  options: ProcessOptions,
): Promise<ProcessResult> {
  const { outputDir, processed, force = false, onWarning } = options;

  try {
    const decrypted = await decryptCacheFile(filePath);
    if (processed.has(decrypted.songId)) return { ok: true };

    let info: SongInfo;
    try {
      info = await fetchSongInfo(decrypted.songId);
    } catch (error) {
      onWarning?.(
        `获取歌曲信息失败: 歌曲 ID=${decrypted.songId}; 缓存=${filePath}; 原因=${formatError(error)}; 将使用 Unknown 占位元数据`,
      );
      info = {
        id: decrypted.songId,
        title: decrypted.songId,
        artists: ['Unknown'],
        album: 'Unknown',
        cover: '',
        year: '',
      };
    }

    const artist = info.artists.join(', ');
    const filename = sanitizeFilename(`${artist} - ${info.title}`);
    const outputPath = path.join(outputDir, `${filename}.mp3`);

    if (!force && (await fileExists(outputPath))) {
      processed.add(decrypted.songId);
      return { ok: true, path: outputPath, skipped: true };
    }

    await fsp.mkdir(path.dirname(outputPath), { recursive: true });

    const format = detectAudioFormat(decrypted.data);
    let audio = format !== 'mp3' ? await convertToMp3(decrypted.data, format) : decrypted.data;

    const lyrics = await fetchLyrics(decrypted.songId).catch(() => null);
    let cover: Buffer | undefined;
    if (info.cover) {
      try {
        const res = await fetch(info.cover.replace(/\?.*$/, ''));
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
