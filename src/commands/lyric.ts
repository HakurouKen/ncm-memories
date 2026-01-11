import { fetchLyric } from '../utils/song';

export interface LyricOptions {
  id: string;
  raw: boolean;
  translation: boolean;
  romaji: boolean;
}

function parseLrcToText(lrc: string): string {
  return lrc
    .split('\n')
    .map((line) => line.replace(/^\[[\d:.]+\]/, '').trim())
    .filter((line) => line && !line.startsWith('['))
    .join('\n');
}

export async function run(options: LyricOptions): Promise<void> {
  const lyric = await fetchLyric(options.id);

  if (!lyric) {
    console.error('未找到歌词');
    process.exit(1);
  }

  const output: string[] = [];

  if (options.raw) {
    output.push(lyric.lyric);
  } else {
    output.push(parseLrcToText(lyric.lyric));
  }

  if (options.translation && lyric.tlyric) {
    if (output.length > 0) output.push('');
    output.push('--- 翻译 ---');
    output.push(options.raw ? lyric.tlyric : parseLrcToText(lyric.tlyric));
  }

  if (options.romaji && lyric.romalrc) {
    if (output.length > 0) output.push('');
    output.push('--- 罗马音 ---');
    output.push(options.raw ? lyric.romalrc : parseLrcToText(lyric.romalrc));
  }

  console.log(output.join('\n'));
}
