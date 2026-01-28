import { Command } from "commander";
import { glob, access } from "node:fs/promises";
import { writeFile, mkdir } from "node:fs/promises";
import { join, dirname } from "node:path";
import { homedir } from "node:os";
import chokidar from "chokidar";
import { decryptCacheFile, detectAudioFormat, convertToMp3 } from "./core";
import {
  fetchSongInfo,
  fetchLyrics,
  mergeLyrics,
  lrcToPlainText,
  saveLyrics,
  writeId3Tags,
  type SongInfo,
} from "./api";

const CACHE_DIRS: Record<string, string> = {
  darwin: join(homedir(), "Library/Containers/com.netease.163music/Data/Caches/online_play_cache"),
  win32: join(homedir(), "AppData/Local/Netease/CloudMusic/Cache/Cache"),
  linux: join(homedir(), ".cache/netease-cloud-music/CachedSongs"),
};

function getDefaultCacheDir(): string {
  return CACHE_DIRS[process.platform] || CACHE_DIRS.linux;
}

function sanitize(name: string): string {
  return name.replace(/[<>:"/\\|?*]/g, "_").trim();
}

async function fileExists(path: string): Promise<boolean> {
  try {
    await access(path);
    return true;
  } catch {
    return false;
  }
}

async function processFile(
  filePath: string,
  outputDir: string,
  processed: Set<string>,
  force = false,
): Promise<{ ok: boolean; path?: string; skipped?: boolean; error?: string }> {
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
    const filename = sanitize(`${artist} - ${info.title}`);
    const outputPath = join(outputDir, `${filename}.mp3`);

    if (!force && (await fileExists(outputPath))) {
      processed.add(decrypted.songId);
      return { ok: true, path: outputPath, skipped: true };
    }

    await mkdir(dirname(outputPath), { recursive: true });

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

    await writeFile(outputPath, audio);

    if (lyrics) {
      const lrcPath = join(outputDir, `${filename}.lrc`);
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

export function createProgram(): Command {
  const program = new Command()
    .name("ncm-memories")
    .description("提取网易云音乐缓存")
    .version("1.0.0");

  program
    .command("extract")
    .description("提取所有缓存文件")
    .option("-c, --cache <path>", "缓存目录", getDefaultCacheDir())
    .option("-o, --output <path>", "输出目录", "./output")
    .option("-f, --force", "覆盖已存在的文件", false)
    .action(async (opts) => {
      console.log(
        `缓存: ${opts.cache}\n输出: ${opts.output}${opts.force ? "\n强制覆盖: 是" : ""}\n`,
      );
      const files: string[] = [];
      for await (const f of glob(join(opts.cache, "*.uc!"))) files.push(f);
      if (!files.length) {
        console.log("未找到缓存文件");
        return;
      }
      console.log(`找到 ${files.length} 个文件\n`);

      const processed = new Set<string>();
      let ok = 0,
        skip = 0,
        fail = 0;
      for (let i = 0; i < files.length; i++) {
        const r = await processFile(files[i], opts.output, processed, opts.force);
        if (r.ok) {
          if (r.skipped) {
            skip++;
            console.log(`[${i + 1}/${files.length}] 跳过: ${r.path}`);
          } else {
            ok++;
            console.log(`[${i + 1}/${files.length}] ${r.path || "已处理"}`);
          }
        } else {
          fail++;
          console.log(`[${i + 1}/${files.length}] 失败: ${r.error}`);
        }
      }
      console.log(`\n完成: ${ok} 成功, ${skip} 跳过, ${fail} 失败`);
    });

  program
    .command("watch")
    .description("监听缓存目录")
    .option("-c, --cache <path>", "缓存目录", getDefaultCacheDir())
    .option("-o, --output <path>", "输出目录", "./output")
    .option("-f, --force", "覆盖已存在的文件", false)
    .action(async (opts) => {
      console.log(
        `监听: ${opts.cache}\n输出: ${opts.output}${opts.force ? "\n强制覆盖: 是" : ""}\nCtrl+C 停止\n`,
      );
      const processed = new Set<string>();
      const watcher = chokidar.watch(join(opts.cache, "*.uc!"), {
        persistent: true,
        ignoreInitial: false,
        awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 100 },
      });

      watcher.on("add", async (f) => {
        const r = await processFile(f, opts.output, processed, opts.force);
        if (r.skipped) console.log(`[SKIP] ${r.path}`);
        else console.log(r.ok ? `[OK] ${r.path || "已处理"}` : `[FAIL] ${r.error}`);
      });

      process.on("SIGINT", () => {
        watcher.close();
        console.log(`\n共处理 ${processed.size} 个文件`);
        process.exit(0);
      });
    });

  return program;
}
