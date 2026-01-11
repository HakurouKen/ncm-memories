import { fetchSongInfo } from '../utils/song';

export interface InfoOptions {
  id: string;
}

export async function run(options: InfoOptions): Promise<void> {
  const info = await fetchSongInfo(options.id);

  console.log(`歌曲: ${info.title}`);
  if (info.subtitle) {
    console.log(`  副标题: ${info.subtitle}`);
  }
  console.log(`  ID: ${info.id}`);
  console.log(`  歌手: ${info.artists.join(' / ')}`);
  console.log(`  专辑: ${info.album}`);
  console.log(`  发布日期: ${info.pubDate}`);
  console.log(`  封面: ${info.cover}`);
}
