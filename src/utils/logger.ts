import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import colors from 'picocolors';

const LOG_LEVEL_NAMES = [
  'trace',
  'log',
  'info',
  'warn',
  'error',
  'silent',
] as const;

export type LogLevelName = (typeof LOG_LEVEL_NAMES)[number];

export enum LogLevel {
  TRACE = 0,
  LOG = 1,
  INFO = 2,
  WARN = 3,
  ERROR = 4,
  SILENT = 5,
}

function parseLogLevel(value: string): LogLevel {
  const index = LOG_LEVEL_NAMES.indexOf(value.toLowerCase() as LogLevelName);
  return index === -1 ? LogLevel.INFO : (index as LogLevel);
}

export interface Logger {
  trace: (message: string) => void;
  log: (message: string) => void;
  info: (message: string) => void;
  success: (message: string) => void;
  warn: (message: string) => void;
  error: (message: string) => void;
}

interface LoggerOptions {
  level?: LogLevel | string;
  logFile?: string;
}

export const defaultLogger: Logger = {
  trace: (message: string) => console.log(message),
  log: (message: string) => console.log(message),
  info: (message: string) => console.info(message),
  success: (message: string) => console.log(message),
  warn: (message: string) => console.warn(message),
  error: (message: string) => console.error(message),
};

export function createLogger(options: LoggerOptions = {}): Logger {
  const level =
    typeof options.level === 'string'
      ? parseLogLevel(options.level)
      : (options.level ?? LogLevel.LOG);
  const logFile =
    options.logFile ?? path.join(os.homedir(), '.ncm-memories.log');
  const fileStream = fs.createWriteStream(logFile, { flags: 'a' });

  const timestamp = (): string => new Date().toISOString();

  const writeToFile = (logLevel: string, message: string): void => {
    fileStream.write(`${timestamp()} [${logLevel}] ${message}\n`);
  };

  return {
    trace: (message: string): void => {
      writeToFile('TRACE', message);
      if (level <= LogLevel.TRACE) {
        console.log(`${colors.dim('→')} ${colors.dim(message)}`);
      }
    },

    log: (message: string): void => {
      writeToFile('LOG', message);
      if (level <= LogLevel.LOG) {
        console.log(`${colors.gray('●')} ${message}`);
      }
    },

    info: (message: string): void => {
      writeToFile('INFO', message);
      if (level <= LogLevel.INFO) {
        console.log(`${colors.blue('ℹ')} ${message}`);
      }
    },

    success: (message: string): void => {
      writeToFile('INFO', message);
      if (level <= LogLevel.INFO) {
        console.log(`${colors.green('✔')} ${message}`);
      }
    },

    warn: (message: string): void => {
      writeToFile('WARN', message);
      if (level <= LogLevel.WARN) {
        console.log(`${colors.yellow('⚠')} ${message}`);
      }
    },

    error: (message: string): void => {
      writeToFile('ERROR', message);
      if (level <= LogLevel.ERROR) {
        console.error(`${colors.red('✖')} ${message}`);
      }
    },
  };
}
