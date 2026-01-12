#!/usr/bin/env node

import fs from 'node:fs';
import { Command } from 'commander';
import { run as runRunCommand } from './commands/run';
import { run as runInfoCommand } from './commands/info';
import { run as runLyricCommand } from './commands/lyric';
import { run as runStopCommand } from './commands/stop';
import { defaultLogger } from './utils/logger';

const program = new Command();

interface RunCliOptions {
  port?: string;
  host?: string;
  output?: string;
  logLevel?: string;
  logFile?: string;
  daemon?: boolean;
}

program
  .command('run')
  .description('启动 HTTPS 代理服务器')
  .option('-p, --port <port>', '监听端口')
  .option('-H, --host <host>', '绑定地址')
  .option('-o, --output <dir>', '歌曲下载目录', process.cwd())
  .option(
    '-l, --log-level <level>',
    '日志级别 (trace/log/info/warn/error/silent)',
    'log'
  )
  .option('--log-file <path>', '日志文件路径')
  .option('-d, --daemon', '在后台运行服务')
  .action((cliOptions: RunCliOptions) => {
    const outputDir = cliOptions.output || process.cwd();
    if (!fs.existsSync(outputDir)) {
      fs.mkdirSync(outputDir, { recursive: true });
    }

    runRunCommand({
      port: cliOptions.port,
      host: cliOptions.host,
      outputDir,
      logLevel: cliOptions.logLevel,
      logFile: cliOptions.logFile,
      daemon: cliOptions.daemon,
    }).catch((error: Error) => {
      defaultLogger.error(`启动代理服务器失败: ${error}`);
      process.exit(1);
    });
  });

program
  .command('stop')
  .description('停止后台运行的代理服务器')
  .action(async () => {
    try {
      await runStopCommand();
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      console.error(`停止代理服务器失败: ${message}`);
      process.exit(1);
    }
  });

program
  .command('info <id>')
  .description('获取歌曲详细信息')
  .action(async (id: string) => {
    try {
      await runInfoCommand({ id });
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      console.error(`获取歌曲信息失败: ${message}`);
      process.exit(1);
    }
  });

interface LyricCliOptions {
  raw?: boolean;
  translation?: boolean;
  romaji?: boolean;
}

program
  .command('lyric <id>')
  .description('获取歌曲歌词')
  .option('-r, --raw', '输出原始 LRC 格式（带时间戳）', false)
  .option('-t, --translation', '同时输出翻译歌词', false)
  .option('-R, --romaji', '同时输出罗马音歌词', false)
  .action(async (id: string, cliOptions: LyricCliOptions) => {
    try {
      await runLyricCommand({
        id,
        raw: cliOptions.raw ?? false,
        translation: cliOptions.translation ?? false,
        romaji: cliOptions.romaji ?? false,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : '未知错误';
      console.error(`获取歌词失败: ${message}`);
      process.exit(1);
    }
  });

program.on('command:*', (operands) => {
  console.error(`未知命令 '${operands[0]}'`);
  console.log('运行 ncm-memories --help 查看可用命令');
  process.exit(1);
});

program.parse();
