import cp from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Command } from 'commander';
import chokidar from 'chokidar';
import { getDefaultCacheDir, getDefaultOutputDir, processFile } from './core';
import { Logger, createDaemonLogger } from './logger';
import pkg from '../package.json';

const PID_FILENAME = '.ncm-memories.pid';
const DEFAULT_LOG_PATH = path.join(os.homedir(), '.ncm-memories.log');

/** 获取 PID 文件路径（当前目录） */
function getPidPath(): string {
  return path.join(process.cwd(), PID_FILENAME);
}

/** 读取守护进程 PID，如果不存在或进程已死则返回 null */
function getDaemonPid(): number | null {
  const pidPath = getPidPath();
  if (!fs.existsSync(pidPath)) return null;

  const pid = parseInt(fs.readFileSync(pidPath, 'utf-8'), 10);
  try {
    process.kill(pid, 0); // signal 0 检查进程是否存在
    return pid;
  } catch {
    fs.unlinkSync(pidPath);
    return null;
  }
}

/** 写入 PID 文件到当前目录 */
function writePidFile(): void {
  fs.writeFileSync(getPidPath(), process.pid.toString(), { mode: 0o644 });
}

/** 删除 PID 文件 */
function removePidFile(): void {
  const pidPath = getPidPath();
  if (fs.existsSync(pidPath)) {
    fs.unlinkSync(pidPath);
  }
}

function createProgram(): Command {
  const defaultOutputDir = getDefaultOutputDir();
  const program = new Command()
    .name('ncm-memories')
    .description('提取网易云音乐缓存')
    .version(pkg.version);

  program
    .command('extract')
    .description('提取所有缓存文件')
    .option('-c, --cache <path>', '缓存目录', getDefaultCacheDir())
    .option('-o, --output <path>', '输出目录', defaultOutputDir)
    .option('-f, --force', '覆盖已存在的文件', false)
    .action(async (opts) => {
      const log = new Logger();

      log.info(`缓存: ${opts.cache}`);
      log.info(`输出: ${opts.output}`);
      if (opts.force) log.info('强制覆盖: 是');

      const files: string[] = [];
      for await (const f of fsp.glob(path.join(opts.cache, '*.uc!'))) files.push(f);
      if (!files.length) {
        log.warn('未找到缓存文件');
        return;
      }
      log.info(`找到 ${files.length} 个文件`);

      const processed = new Set<string>();
      let ok = 0,
        skip = 0,
        fail = 0;

      for (let i = 0; i < files.length; i++) {
        // 顺序处理可控制 API 请求速率并保持日志顺序
        // oxlint-disable-next-line no-await-in-loop
        const r = await processFile(files[i], {
          outputDir: opts.output,
          processed,
          force: opts.force,
          onWarning: (message) => log.warn(`[${i + 1}/${files.length}] ${message}`),
        });
        if (r.ok) {
          if (r.skipped) {
            skip++;
            log.info(`[${i + 1}/${files.length}] 跳过: ${r.path || ''}`);
          } else {
            ok++;
            log.success(`[${i + 1}/${files.length}] ${r.path || '已处理'}`);
          }
        } else {
          fail++;
          log.error(`[${i + 1}/${files.length}] ${r.error || '未知错误'}`);
        }
      }
      log.info(`完成: ${ok} 成功, ${skip} 跳过, ${fail} 失败`);
    });

  program
    .command('watch')
    .description('监听缓存目录')
    .option('-c, --cache <path>', '缓存目录', getDefaultCacheDir())
    .option('-o, --output <path>', '输出目录', defaultOutputDir)
    .option('-f, --force', '覆盖已存在的文件', false)
    .option('--skip-existing', '跳过启动时已存在的缓存文件', false)
    .action(async (opts) => {
      const isDaemon = process.env.NCM_DAEMON === '1';
      const log = isDaemon ? createDaemonLogger() : new Logger();

      if (isDaemon) {
        writePidFile();
        log.info(`守护进程启动 (PID: ${process.pid})`);
      } else {
        log.info(`监听: ${opts.cache}`);
        log.info(`输出: ${opts.output}`);
        if (opts.force) log.info('强制覆盖: 是');
        log.info('Ctrl+C 停止');
      }

      const processed = new Set<string>();
      let initialFiles = 0;
      let initialScanComplete = false;
      let activeTasks = 0;
      let taskSequence = 0;
      const watcher = chokidar.watch(opts.cache, {
        persistent: true,
        ignoreInitial: opts.skipExisting,
        awaitWriteFinish: { stabilityThreshold: 2000, pollInterval: 100 },
      });

      watcher.on('add', async (f) => {
        if (!f.endsWith('.uc!')) return;
        const batch = initialScanComplete ? '实时新增' : '初始扫描';
        const taskId = ++taskSequence;
        if (!initialScanComplete) initialFiles++;
        activeTasks++;

        try {
          const r = await processFile(f, {
            outputDir: opts.output,
            processed,
            force: opts.force,
            onWarning: (message) =>
              log.warn(`[任务=${taskId}; 批次=${batch}; 活动任务=${activeTasks}] ${message}`),
          });
          if (r.skipped) {
            log.info(`跳过: ${r.path || ''}`);
          } else if (r.ok) {
            log.success(r.path || '已处理');
          } else {
            log.error(r.error || '未知错误');
          }
        } finally {
          activeTasks--;
        }
      });

      watcher.on('ready', () => {
        initialScanComplete = true;
        if (opts.skipExisting) {
          log.info('初始扫描完成，已跳过启动时已有的缓存文件');
          return;
        }
        log.info(`初始扫描完成: 发现 ${initialFiles} 个缓存文件，当前活动任务 ${activeTasks}`);
      });

      const cleanup = () => {
        void watcher.close();
        if (isDaemon) {
          removePidFile();
        }
        log.info(`共处理 ${processed.size} 个文件`);
        process.exit(0);
      };

      process.on('SIGINT', cleanup);
      process.on('SIGTERM', cleanup);
    });

  program
    .command('start')
    .description('后台启动监听（日志写入文件）')
    .option('-c, --cache <path>', '缓存目录', getDefaultCacheDir())
    .option('-o, --output <path>', '输出目录', defaultOutputDir)
    .option('-l, --log <path>', '日志文件路径', DEFAULT_LOG_PATH)
    .option('-f, --force', '覆盖已存在的文件', false)
    .option('--skip-existing', '跳过启动时已存在的缓存文件', false)
    .action(async (opts) => {
      const log = new Logger();
      const existingPid = getDaemonPid();
      if (existingPid !== null) {
        log.warn(`守护进程已在运行 (PID: ${existingPid})`);
        process.exit(1);
      }

      const outputDir = path.resolve(opts.output);
      const logFilePath = path.resolve(opts.log);
      await fsp.mkdir(outputDir, { recursive: true });
      await fsp.mkdir(path.dirname(logFilePath), { recursive: true });
      // Node.js 22+ 不再接受 WriteStream 作为 stdio，必须使用文件描述符
      const logFd = fs.openSync(logFilePath, 'a');

      const child = cp.spawn(
        process.execPath,
        [
          process.argv[1],
          'watch',
          '-c',
          opts.cache,
          '-o',
          outputDir,
          ...(opts.force ? ['-f'] : []),
          ...(opts.skipExisting ? ['--skip-existing'] : []),
        ],
        {
          detached: true,
          stdio: ['ignore', logFd, logFd],
          env: { ...process.env, NCM_DAEMON: '1' },
        },
      );

      // 父进程关闭文件描述符，子进程已继承
      fs.closeSync(logFd);

      child.unref();
      log.success(`守护进程已启动 (PID: ${child.pid})`);
      log.info(`日志: ${logFilePath}`);
      process.exit(0);
    });

  program
    .command('stop')
    .description('停止后台监听')
    .action(() => {
      const log = new Logger();
      const pid = getDaemonPid();
      if (pid === null) {
        log.info('守护进程未运行');
        process.exit(0);
      }

      log.info(`正在停止守护进程 (PID: ${pid})...`);
      process.kill(pid, 'SIGTERM');

      const maxWait = 5000;
      const start = Date.now();
      const checkInterval = setInterval(() => {
        try {
          process.kill(pid, 0);
          if (Date.now() - start >= maxWait) {
            clearInterval(checkInterval);
            try {
              process.kill(pid, 'SIGKILL');
            } catch {}
            removePidFile();
            log.warn('守护进程已强制停止');
            process.exit(0);
          }
        } catch {
          clearInterval(checkInterval);
          removePidFile();
          log.success('守护进程已停止');
          process.exit(0);
        }
      }, 100);
    });

  return program;
}

createProgram().parse();
