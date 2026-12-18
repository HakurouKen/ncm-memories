import crypto from 'node:crypto';
import fsp from 'node:fs/promises';
import * as cheerio from 'cheerio';
import UserAgent from 'user-agents';
import NodeID3 from 'node-id3';

const userAgent = new UserAgent({ deviceCategory: 'desktop' });

const MODULUS =
  '00e0b509f6259df8642dbc35662901477df22677ec152b5ff68ace615bb7b725152b3ab17a876aea8a5aa76d2e417629ec4ee341f56135fccf695280104e0312ecbda92557c93870114af6c9d05c4f7f0c3685b7a46bee255932575cce10b424d813cfe4875d3e82047b97ddef52741d546b8e289dc6935b3ece0462db0a22b8e7';
const NONCE = '0CoJUm6Qyw8W8jud';
const PUB_KEY = '010001';
const IV = Buffer.from('0102030405060708');

function aesEncrypt(text: string, key: string): string {
  const buf = Buffer.from(text, 'utf8');
  const pad = 16 - (buf.length % 16);
  const padded = Buffer.concat([buf, Buffer.alloc(pad, pad)]);
  const cipher = crypto.createCipheriv('aes-128-cbc', key, IV);
  cipher.setAutoPadding(false);
  return Buffer.concat([cipher.update(padded), cipher.final()]).toString('base64');
}

function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  let result = 1n;
  base = base % mod;
  while (exp > 0n) {
    if (exp % 2n === 1n) result = (result * base) % mod;
    exp = exp >> 1n;
    base = (base * base) % mod;
  }
  return result;
}

function encryptWeapi(data: object) {
  const text = JSON.stringify(data);
  const secKey = crypto.randomBytes(16).toString('hex').slice(0, 16);
  const params = aesEncrypt(aesEncrypt(text, NONCE), secKey);
  const reversed = Buffer.from(secKey).reverse();
  const encSecKey = modPow(
    BigInt('0x' + reversed.toString('hex')),
    BigInt('0x' + PUB_KEY),
    BigInt('0x' + MODULUS),
  )
    .toString(16)
    .padStart(256, '0');
  return { params, encSecKey };
}

export interface SongInfo {
  id: string;
  title: string;
  artists: string[];
  album: string;
  cover: string;
  year: string;
}

async function fetchSongDetails(id: string): Promise<SongInfo> {
  const url = `https://music.163.com/api/song/detail/?ids=${encodeURIComponent(`[${id}]`)}`;
  const res = await fetch(url, {
    headers: { 'User-Agent': userAgent.toString() },
    signal: AbortSignal.timeout(10_000),
  });
  const context = `歌曲 ID=${id}; HTTP=${res.status}`;
  if (!res.ok) throw new Error(`歌曲详情请求失败: ${context}`);

  // 接口有时以 text/plain 返回 JSON，直接解析响应正文。
  const data: unknown = await res.json();
  if (
    !data ||
    typeof data !== 'object' ||
    !('code' in data) ||
    data.code !== 200 ||
    !('songs' in data) ||
    !Array.isArray(data.songs)
  ) {
    throw new Error(`歌曲详情响应无效: ${context}`);
  }

  const song: unknown = data.songs.find(
    (entry: unknown) =>
      entry &&
      typeof entry === 'object' &&
      'id' in entry &&
      (typeof entry.id === 'string' || typeof entry.id === 'number') &&
      String(entry.id) === id,
  );
  if (
    !song ||
    typeof song !== 'object' ||
    !('name' in song) ||
    typeof song.name !== 'string' ||
    !song.name.trim() ||
    !('artists' in song) ||
    !Array.isArray(song.artists)
  ) {
    throw new Error(`未找到匹配的歌曲详情: ${context}`);
  }
  const artists = song.artists.flatMap((artist: unknown) =>
    artist &&
    typeof artist === 'object' &&
    'name' in artist &&
    typeof artist.name === 'string' &&
    artist.name.trim()
      ? [artist.name.trim()]
      : [],
  );
  if (!artists.length) throw new Error(`歌曲详情缺少歌手信息: ${context}`);

  const album = 'album' in song && song.album && typeof song.album === 'object' ? song.album : {};
  const published =
    'publishTime' in album && typeof album.publishTime === 'number' && album.publishTime > 0
      ? new Date(album.publishTime)
      : null;
  return {
    id,
    title: song.name.trim(),
    artists,
    album: 'name' in album && typeof album.name === 'string' ? album.name.trim() : '',
    cover: 'picUrl' in album && typeof album.picUrl === 'string' ? album.picUrl : '',
    year: published && !Number.isNaN(published.getTime()) ? String(published.getUTCFullYear()) : '',
  };
}

/** 获取歌曲元数据，歌曲页返回 JSON 时尝试歌曲详情接口。
 * @param id 网易云音乐歌曲 ID。
 * @returns 歌名、歌手、专辑、封面和发行年份。
 * @throws 无法取得或解析歌曲元数据时抛出错误。
 */
export async function fetchSongInfo(id: string): Promise<SongInfo> {
  const requestUrl = `https://music.163.com/song?id=${id}`;
  const res = await fetch(requestUrl, {
    headers: { 'User-Agent': userAgent.toString() },
  });
  const responseUrl = res.url || requestUrl;
  const status = `${res.status}${res.statusText ? ` ${res.statusText}` : ''}`;
  const contentType = res.headers.get('content-type') || '未知';
  const responseContext = `歌曲 ID=${id}; HTTP=${status}; content-type="${contentType}"; URL=${responseUrl}`;
  if (contentType.toLowerCase().includes('application/json') && /^[0-9]+$/.test(id)) {
    await res.body?.cancel();
    try {
      return await fetchSongDetails(id);
    } catch (cause) {
      throw new Error(`歌曲信息页面返回 JSON，且详情查询失败: ${responseContext}`, { cause });
    }
  }
  if (!res.ok) {
    throw new Error(`歌曲信息请求失败: ${responseContext}`);
  }

  const html = await res.text();
  const pageContext = `${responseContext}; 响应长度=${Buffer.byteLength(html, 'utf8')} 字节`;
  const $ = cheerio.load(html);
  const cnt = $('.cnt');
  if (!cnt.length) {
    throw new Error(`歌曲信息页面解析失败: ${pageContext}; 未找到歌曲信息区域 .cnt`);
  }

  const title = cnt.find('.tit em').text().trim();
  const artists = cnt
    .find('p.des')
    .first()
    .find('a.s-fc7, span.s-fc7')
    .toArray()
    .map((el) => $(el).text().trim());
  const missingFields: string[] = [];
  if (!title) missingFields.push('标题选择器 .tit em');
  if (!artists.length) missingFields.push('歌手选择器 p.des:first a.s-fc7/span.s-fc7');
  if (missingFields.length) {
    throw new Error(
      `歌曲信息页面解析失败: ${pageContext}; 缺少必要字段: ${missingFields.join(', ')}`,
    );
  }

  const jsonLd = $('script[type="application/ld+json"]').html();
  let year = '';
  if (jsonLd)
    try {
      year = (JSON.parse(jsonLd).pubDate || '').split('T')[0].split('-')[0];
    } catch {}

  return {
    id,
    title,
    artists,
    album: cnt.find('p.des').eq(1).find('a.s-fc7, span.s-fc7').text().trim(),
    cover: $('.cvrwrap img').attr('data-src') || $('.cvrwrap img').attr('src') || '',
    year,
  };
}

export interface Lyrics {
  original: string;
  translated?: string;
}

export async function fetchLyrics(id: string): Promise<Lyrics | null> {
  const data = encryptWeapi({ id, lv: -1, tv: -1, rv: -1 });
  const res = await fetch('https://music.163.com/weapi/song/lyric?csrf_token=', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      'User-Agent': userAgent.toString(),
      Referer: 'https://music.163.com',
    },
    body: `params=${encodeURIComponent(data.params)}&encSecKey=${encodeURIComponent(data.encSecKey)}`,
  });
  const result = (await res.json()) as {
    code: number;
    lrc?: { lyric: string };
    tlyric?: { lyric: string };
  };
  const lyric = result.lrc?.lyric?.trim();
  if (result.code !== 200 || !lyric || lyric === '[00:00.00]') return null;
  return { original: lyric, translated: result.tlyric?.lyric };
}

export function mergeLyrics(original: string, translated?: string): string {
  if (!translated) return original;
  const parse = (lrc: string) => {
    const map = new Map<string, string[]>();
    for (const line of lrc.split('\n')) {
      const m = line.match(/^\[(\d{2}:\d{2}\.\d{2,3})\](.*)$/);
      if (m) {
        if (!map.has(m[1])) map.set(m[1], []);
        map.get(m[1])!.push(m[2]);
      }
    }
    return map;
  };
  const orig = parse(original),
    trans = parse(translated);
  const times = [...new Set([...orig.keys(), ...trans.keys()])].sort();
  return times
    .flatMap((t) =>
      (orig.get(t) || [])
        .map((l) => `[${t}]${l}`)
        .concat((trans.get(t) || []).filter((l) => l.trim()).map((l) => `[${t}]${l}`)),
    )
    .join('\n');
}

export function lrcToPlainText(lrc: string): string {
  return lrc
    .split('\n')
    .map((l) => l.match(/^\[\d{2}:\d{2}\.\d{2,3}\](.*)$/)?.[1])
    .filter((l) => l?.trim())
    .join('\n');
}

export async function saveLyrics(filePath: string, content: string): Promise<void> {
  await fsp.writeFile(filePath, content, 'utf-8');
}

export async function writeId3Tags(
  buffer: Buffer,
  info: {
    title: string;
    artist: string;
    album: string;
    year?: string;
    cover?: Buffer;
    lyrics?: string;
  },
): Promise<Buffer> {
  const tags: NodeID3.Tags = { title: info.title, artist: info.artist, album: info.album };
  if (info.year) tags.year = info.year;
  if (info.cover)
    tags.image = {
      mime: 'image/jpeg',
      type: { id: 3, name: 'front cover' },
      description: 'Cover',
      imageBuffer: info.cover,
    };
  if (info.lyrics) tags.unsynchronisedLyrics = { language: 'chi', text: info.lyrics };
  const result = NodeID3.write(tags, buffer);
  if (!result || result instanceof Error) throw new Error('写入 ID3 标签失败');
  return result as Buffer;
}
