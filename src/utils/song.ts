import * as cheerio from 'cheerio';
import UserAgent from 'user-agents';
import { encryptWeapi } from '../utils/crypto';

const userAgent = new UserAgent({ deviceCategory: 'desktop' });

export interface Lyric {
  lyric: string;
  tlyric?: string;
  romalrc?: string;
}

interface LyricApiResponse {
  code: number;
  lrc?: { lyric: string };
  tlyric?: { lyric: string };
  romalrc?: { lyric: string };
}

export interface SongInfo {
  id: string;
  title: string;
  subtitle?: string;
  artists: string[];
  album: string;
  cover: string;
  pubDate: string;
}

export async function fetchSongInfo(id: string): Promise<SongInfo> {
  const url = `https://music.163.com/song?id=${id}`;

  const response = await fetch(url, {
    headers: {
      'User-Agent': userAgent.toString(),
    },
  });

  if (!response.ok) {
    throw new Error(`请求失败: ${response.status} ${response.statusText}`);
  }

  const html = await response.text();
  const $ = cheerio.load(html);

  const cnt = $('.cnt');
  if (!cnt.length) {
    throw new Error('未找到歌曲信息');
  }

  const title = cnt.find('.tit em').text().trim();
  const subtitle = cnt.find('.subtit').text().trim() || undefined;

  const artists = cnt
    .find('p.des')
    .first()
    .find('a')
    .toArray()
    .map((el) => $(el).text().trim());

  const album = cnt.find('p.des').eq(1).find('a').text().trim();

  const cover =
    $('.cvrwrap img').attr('data-src') || $('.cvrwrap img').attr('src') || '';

  const jsonLdScript = $('script[type="application/ld+json"]').html();
  let pubDate = '';
  if (jsonLdScript) {
    const jsonLd = JSON.parse(jsonLdScript) as { pubDate?: string };
    if (jsonLd.pubDate) {
      pubDate = jsonLd.pubDate.split('T')[0];
    }
  }

  return {
    id,
    title,
    subtitle,
    artists,
    album,
    cover,
    pubDate,
  };
}

export async function fetchLyric(id: string): Promise<Lyric | null> {
  const url = 'https://music.163.com/weapi/song/lyric?csrf_token=';
  const data = encryptWeapi({
    id,
    lv: -1,
    tv: -1,
    rv: -1,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent.toString(),
      Referer: 'https://music.163.com',
    },
    body: `params=${encodeURIComponent(data.params)}&encSecKey=${encodeURIComponent(data.encSecKey)}`,
  });

  if (!response.ok) {
    return null;
  }

  const result = (await response.json()) as LyricApiResponse;
  const lyric = result.lrc?.lyric?.trim();
  if (result.code !== 200 || !lyric || lyric.trim() === '[00:00.00]暂无歌词') {
    return null;
  }

  return {
    lyric,
    tlyric: result.tlyric?.lyric || undefined,
    romalrc: result.romalrc?.lyric || undefined,
  };
}
