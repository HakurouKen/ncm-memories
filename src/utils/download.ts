import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import NodeID3 from 'node-id3';
import { fetchSongInfo, fetchLyric, type SongInfo } from './song';
import { defaultLogger, type Logger } from './logger';

export interface DownloadOptions {
  outputDir?: string;
  logger?: Logger;
  maxRetries?: number;
  retryDelay?: number;
}

interface PlayerUrlData {
  id: number;
  url: string;
  type: string;
  code: number;
}

interface PlayerUrlResponse {
  data: PlayerUrlData[];
  code: number;
}

function sanitizeFilename(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, '_').trim();
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries: number,
  retryDelay: number,
  onRetry?: (attempt: number, error: Error) => void
): Promise<T> {
  let lastError: Error | null = null;
  for (let attempt = 1; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error instanceof Error ? error : new Error(String(error));
      if (attempt < maxRetries) {
        onRetry?.(attempt, lastError);
        await sleep(retryDelay);
      }
    }
  }
  throw lastError;
}

async function downloadBuffer(url: string): Promise<Buffer> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`Download failed: ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function convertToMp3(
  inputPath: string,
  outputPath: string
): Promise<void> {
  return new Promise((resolve, reject) => {
    const ffmpeg = spawn('ffmpeg', [
      '-i',
      inputPath,
      '-y',
      '-acodec',
      'libmp3lame',
      '-q:a',
      '2',
      outputPath,
    ]);

    ffmpeg.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(
          new Error(
            `ffmpeg 退出码 ${code}，请确保已安装 ffmpeg: https://ffmpeg.org/download.html`
          )
        );
      }
    });

    ffmpeg.on('error', (err) => {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        reject(
          new Error('未找到 ffmpeg，请先安装: https://ffmpeg.org/download.html')
        );
      } else {
        reject(err);
      }
    });
  });
}

async function fetchCoverBuffer(coverUrl: string): Promise<Buffer | null> {
  if (!coverUrl) return null;
  try {
    const response = await fetch(coverUrl);
    if (!response.ok) return null;
    return Buffer.from(await response.arrayBuffer());
  } catch {
    return null;
  }
}

async function writeId3Tags(
  mp3Path: string,
  songInfo: SongInfo
): Promise<void> {
  const coverBuffer = await fetchCoverBuffer(songInfo.cover);

  const tags: NodeID3.Tags = {
    title: songInfo.title,
    artist: songInfo.artists.join(' / '),
    album: songInfo.album,
    year: songInfo.pubDate?.split('-')[0],
  };

  if (coverBuffer) {
    tags.image = {
      mime: 'image/jpeg',
      type: { id: 3, name: 'front cover' },
      description: 'Cover',
      imageBuffer: coverBuffer,
    };
  }

  const success = NodeID3.write(tags, mp3Path);
  if (!success) {
    throw new Error('Failed to write ID3 tags');
  }
}

export async function downloadSong(
  songId: number,
  audioUrl: string,
  audioType: string,
  options: DownloadOptions = {}
): Promise<string> {
  const outputDir = options.outputDir || process.cwd();
  const log = options.logger || defaultLogger;
  const maxRetries = options.maxRetries ?? 3;
  const retryDelay = options.retryDelay ?? 1000;

  log.trace(`[${songId}] 获取歌曲信息`);
  const songInfo = await withRetry(
    () => fetchSongInfo(String(songId)),
    maxRetries,
    retryDelay,
    (attempt, error) =>
      log.warn(`获取歌曲信息失败 (${attempt}/${maxRetries}): ${error.message}`)
  );

  const artistName = songInfo.artists.join(', ');
  const filename = sanitizeFilename(`${songInfo.title}-${artistName}.mp3`);
  const outputPath = path.join(outputDir, filename);

  log.trace(`[${songId}] 下载音频: ${audioUrl}`);
  const audioBuffer = await withRetry(
    () => downloadBuffer(audioUrl),
    maxRetries,
    retryDelay,
    (attempt, error) =>
      log.warn(`下载音频失败 (${attempt}/${maxRetries}): ${error.message}`)
  );

  const tempPath = path.join(outputDir, `temp_${songId}.${audioType}`);
  fs.writeFileSync(tempPath, audioBuffer);

  try {
    if (audioType !== 'mp3') {
      log.trace(`[${songId}] 转换格式: ${audioType} → mp3`);
      await convertToMp3(tempPath, outputPath);
      fs.unlinkSync(tempPath);
    } else {
      fs.renameSync(tempPath, outputPath);
    }
  } catch (error) {
    if (fs.existsSync(tempPath)) {
      fs.unlinkSync(tempPath);
    }
    throw error;
  }

  log.trace(`[${songId}] 写入 ID3 标签: ${songInfo.title} - ${artistName}`);
  await writeId3Tags(outputPath, songInfo);

  log.trace(`[${songId}] 获取歌词`);
  const lyric = await fetchLyric(String(songId));
  if (lyric) {
    const lyricFilename = sanitizeFilename(
      `${songInfo.title}-${artistName}.lrc`
    );
    const lyricPath = path.join(outputDir, lyricFilename);
    fs.writeFileSync(lyricPath, lyric.lyric, 'utf-8');
    log.success(`歌词已保存: ${lyricFilename}`);
  }

  log.success(`下载完成: ${filename}`);
  return outputPath;
}

export function parsePlayerUrlResponse(body: string): PlayerUrlData[] {
  try {
    const response = JSON.parse(body) as PlayerUrlResponse;
    if (response.code !== 200 || !response.data) {
      return [];
    }
    return response.data.filter((item) => item.url && item.code === 200);
  } catch {
    return [];
  }
}
