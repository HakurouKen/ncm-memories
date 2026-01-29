import pc from "picocolors";

export type LogLevel = "debug" | "info" | "success" | "warn" | "error";

export interface LoggerOptions {
  timestamp?: boolean;
  color?: boolean;
}

interface Badge {
  text: string;
  color: (s: string) => string;
}

const BADGES: Record<LogLevel, Badge> = {
  debug: { text: "DEBUG", color: pc.gray },
  info: { text: "INFO", color: pc.cyan },
  success: { text: "OK", color: pc.green },
  warn: { text: "WARN", color: pc.yellow },
  error: { text: "FAIL", color: pc.red },
};

export class Logger {
  private options: Required<LoggerOptions>;

  constructor(options: LoggerOptions = {}) {
    this.options = {
      timestamp: options.timestamp ?? false,
      color: options.color ?? true,
    };
  }

  private format(level: LogLevel, messages: unknown[]): string {
    const parts: string[] = [];
    const badge = BADGES[level];
    const colorFn = this.options.color ? badge.color : (s: string) => s;

    if (this.options.timestamp) {
      parts.push(pc.dim(`[${new Date().toISOString()}]`));
    }
    parts.push(colorFn(`[${badge.text}]`));
    parts.push(messages.map((m) => (typeof m === "string" ? m : String(m))).join(" "));

    return parts.join(" ");
  }

  debug(...messages: unknown[]): void {
    console.log(this.format("debug", messages));
  }

  info(...messages: unknown[]): void {
    console.log(this.format("info", messages));
  }

  success(...messages: unknown[]): void {
    console.log(this.format("success", messages));
  }

  warn(...messages: unknown[]): void {
    console.warn(this.format("warn", messages));
  }

  error(...messages: unknown[]): void {
    console.error(this.format("error", messages));
  }
}

export const logger = new Logger();

export function createDaemonLogger(): Logger {
  return new Logger({ timestamp: true });
}
