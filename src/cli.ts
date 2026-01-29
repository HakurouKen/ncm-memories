import fsp from "node:fs/promises";
import path from "node:path";
import { Command } from "commander";
import chokidar from "chokidar";
import { getDefaultCacheDir, processFile } from "./core";
import pkg from "../package.json";

function createProgram(): Command {
  const program = new Command()
    .name("ncm-memories")
    .description("提取网易云音乐缓存")
    .version(pkg.version);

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
      for await (const f of fsp.glob(path.join(opts.cache, "*.uc!"))) files.push(f);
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
        const r = await processFile(files[i], {
          outputDir: opts.output,
          processed,
          force: opts.force,
        });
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
      const watcher = chokidar.watch(opts.cache, {
        persistent: true,
        ignoreInitial: false,
        awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 100 },
      });

      watcher.on("add", async (f) => {
        if (!f.endsWith(".uc!")) return;
        const r = await processFile(f, {
          outputDir: opts.output,
          processed,
          force: opts.force,
        });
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

createProgram().parse();
