// 核心功能
export {
  detectAudioFormat,
  decryptCacheFile,
  convertToMp3,
  processFile,
  getDefaultCacheDir,
  getDefaultOutputDir,
  sanitizeFilename,
  CACHE_DIRS,
  type AudioFormat,
  type DecryptedFile,
  type ProcessResult,
  type ProcessOptions,
} from './core';

// API 功能
export {
  fetchSongInfo,
  fetchLyrics,
  mergeLyrics,
  lrcToPlainText,
  saveLyrics,
  writeId3Tags,
  type SongInfo,
  type Lyrics,
} from './api';
