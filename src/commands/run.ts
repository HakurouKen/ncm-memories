import net from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { spawn } from 'node:child_process';
import type { Duplex, Transform } from 'node:stream';
import type http from 'node:http';
import colors from 'picocolors';
import { Proxy as MitmProxy } from 'http-mitm-proxy';
import type { IContext } from 'http-mitm-proxy';
import { downloadSong, parsePlayerUrlResponse } from '../utils/download';
import { createLogger, type Logger } from '../utils/logger';

const DEFAULT_PORT = 9163;
const DEFAULT_HOST = '0.0.0.0';
const MAX_PORT_RETRIES = 10;

export const PID_FILE = 'ncm-memories.pid';
const DAEMON_ENV_VAR = 'NCM_MEMORIES_DAEMON';

const TARGET_HOSTS = [
  'interface.music.163.com',
  'interface3.music.163.com',
  'interfacepc.music.163.com',
];

export interface RunOptions {
  port?: string;
  host?: string;
  outputDir?: string;
  logLevel?: string;
  logFile?: string;
  daemon?: boolean;
}

function parsePort(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const port = parseInt(value, 10);
  if (isNaN(port) || port < 1 || port > 65535) {
    throw new Error(`无效的端口号: ${value}`);
  }
  return port;
}

const PLAYER_URL_PATH = '/eapi/song/enhance/player/url';

function isTargetHost(host: string): boolean {
  return TARGET_HOSTS.some((target) => host.startsWith(target));
}

function isTargetRequest(host: string, path: string): boolean {
  return isTargetHost(host) && path.startsWith(PLAYER_URL_PATH);
}

function createDirectTunnel(
  req: http.IncomingMessage,
  clientSocket: Duplex
): void {
  const url = req.url || '';
  const [host, portStr] = url.split(':');
  const port = parseInt(portStr, 10) || 443;

  const serverSocket = net.connect({ host, port, allowHalfOpen: true }, () => {
    clientSocket.write('HTTP/1.1 200 Connection Established\r\n\r\n');
    serverSocket.pipe(clientSocket);
    clientSocket.pipe(serverSocket);
  });

  serverSocket.on('error', () => {
    clientSocket.destroy();
  });

  clientSocket.on('error', () => {
    serverSocket.destroy();
  });

  serverSocket.on('end', () => {
    clientSocket.end();
  });

  clientSocket.on('end', () => {
    serverSocket.end();
  });
}

function isPortAvailable(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.once('error', () => resolve(false));
    server.once('listening', () => {
      server.close();
      resolve(true);
    });
    server.listen(port, host);
  });
}

async function findAvailablePort(
  startPort: number,
  host: string,
  logger: Logger
): Promise<number> {
  for (let i = 0; i < MAX_PORT_RETRIES; i++) {
    const port = startPort + i;
    if (await isPortAvailable(port, host)) {
      return port;
    }
    logger.warn(`端口 ${port} 已被占用，尝试下一个...`);
  }
  throw new Error(
    `无法找到可用端口 (已尝试 ${startPort}-${startPort + MAX_PORT_RETRIES - 1})`
  );
}

function isTextContent(contentType: string | undefined): boolean {
  if (!contentType) return false;
  return (
    contentType.includes('application/json') || contentType.includes('text/')
  );
}

function getDecompressor(encoding: string | undefined): Transform | null {
  if (!encoding) return null;
  if (encoding.includes('br')) return zlib.createBrotliDecompress();
  if (encoding.includes('gzip')) return zlib.createGunzip();
  if (encoding.includes('deflate')) return zlib.createInflate();
  return null;
}

export function getPidFilePath(): string {
  return path.join(process.cwd(), PID_FILE);
}

function writePidFile(): void {
  fs.writeFileSync(getPidFilePath(), String(process.pid), 'utf-8');
}

function removePidFile(): void {
  try {
    fs.unlinkSync(getPidFilePath());
  } catch {
    /* ignore */
  }
}

function setupProcessCleanup(logger: Logger): void {
  const cleanup = () => removePidFile();

  process.on('exit', cleanup);
  process.on('SIGINT', () => {
    logger.info('收到 SIGINT 信号，正在停止...');
    cleanup();
    process.exit(0);
  });
  process.on('SIGTERM', () => {
    logger.info('收到 SIGTERM 信号，正在停止...');
    cleanup();
    process.exit(0);
  });
}

function isDaemonChild(): boolean {
  return process.env[DAEMON_ENV_VAR] === '1';
}

function spawnDaemon(options: RunOptions): void {
  const cwd = options.outputDir ?? process.cwd();
  const args = process.argv
    .slice(2)
    .filter((arg) => arg !== '--daemon' && arg !== '-d');
  const scriptPath = process.argv[1];

  const isTypeScript =
    scriptPath.endsWith('.ts') || scriptPath.endsWith('.mts');

  const spawnArgs = isTypeScript
    ? ['--import', 'tsx', scriptPath, ...args]
    : [scriptPath, ...args];

  const child = spawn(process.execPath, spawnArgs, {
    detached: true,
    stdio: 'ignore',
    env: {
      ...process.env,
      [DAEMON_ENV_VAR]: '1',
    },
    cwd,
  });

  child.unref();

  console.log(`${colors.green('✔')} 代理服务器已在后台启动，PID: ${child.pid}`);
}

export async function run(options: RunOptions = {}) {
  if (options.daemon && !isDaemonChild()) {
    spawnDaemon(options);
    return null;
  }

  const logger = createLogger({
    level: options.logLevel,
    logFile: options.logFile,
  });

  if (isDaemonChild()) {
    writePidFile();
    setupProcessCleanup(logger);
    logger.info(`代理服务器以后台模式启动，PID: ${process.pid}`);
  }

  const host = options.host ?? DEFAULT_HOST;
  const parsedPort = parsePort(options.port);
  const port = await findAvailablePort(
    parsedPort ?? DEFAULT_PORT,
    host,
    logger
  );
  const outputDir = options.outputDir ?? process.cwd();
  const proxy = new MitmProxy();

  const logTargetResponse = (
    status: number,
    url: string,
    body: string | null
  ): void => {
    const statusColor =
      status >= 200 && status < 400 ? colors.green : colors.red;
    const content =
      body !== null ? colors.dim(body) : colors.dim('[binary data]');
    logger.trace(`← ${statusColor(String(status))} ${url} ${content}`);
  };

  const handlePlayerUrlResponse = async (body: string): Promise<void> => {
    const songs = parsePlayerUrlResponse(body);
    for (const song of songs) {
      try {
        await downloadSong(song.id, song.url, song.type, { outputDir, logger });
      } catch (error) {
        const message = error instanceof Error ? error.message : 'unknown';
        logger.error(`下载失败 ${song.id}: ${message}`);
      }
    }
  };

  proxy.onError((ctx, err) => {
    const reqHost = ctx?.clientToProxyRequest?.headers?.host || '';
    const reqPath = ctx?.clientToProxyRequest?.url || '';
    if (!isTargetRequest(reqHost, reqPath)) {
      return;
    }
    logger.error(`${reqPath} ${err?.message || 'unknown'}`);
  });

  proxy.onConnect((req, socket, _head, callback) => {
    const url = req.url || '';
    const connectHost = url.split(':')[0];
    if (isTargetHost(connectHost)) {
      return callback();
    }
    logger.trace(`→ ${colors.yellow('TUNNEL')} https://${url}`);
    createDirectTunnel(req, socket);
  });

  proxy.onRequest((ctx: IContext, callback) => {
    const req = ctx.clientToProxyRequest;
    const reqHost = req.headers.host || '';
    const reqPath = req.url || '';

    if (!isTargetRequest(reqHost, reqPath)) {
      return callback();
    }

    const protocol = ctx.isSSL ? 'https' : 'http';
    const url = `${protocol}://${reqHost}${reqPath}`;

    const responseChunks: Buffer[] = [];
    let contentType: string | undefined;
    let contentEncoding: string | undefined;

    ctx.onResponse((ctx, callback) => {
      const res = ctx.serverToProxyResponse;
      contentType = res?.headers['content-type'];
      contentEncoding = res?.headers['content-encoding'];
      return callback();
    });

    ctx.onResponseData((_ctx, chunk, callback) => {
      responseChunks.push(chunk);
      return callback(null, chunk);
    });

    ctx.onResponseEnd((ctx, callback) => {
      const res = ctx.serverToProxyResponse;
      const status = res?.statusCode || 0;

      if (!isTextContent(contentType) || responseChunks.length === 0) {
        logTargetResponse(status, url, null);
        return callback();
      }

      const rawBody = Buffer.concat(responseChunks);
      const decompressor = getDecompressor(contentEncoding);

      const processBody = (body: string) => {
        logTargetResponse(status, url, body);
        if (status === 200) {
          handlePlayerUrlResponse(body).catch((err) => {
            logger.error(`处理播放链接失败: ${err.message}`);
          });
        }
      };

      if (decompressor) {
        const chunks: Buffer[] = [];
        decompressor.on('data', (chunk: Buffer) => chunks.push(chunk));
        decompressor.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf-8');
          processBody(body);
          callback();
        });
        decompressor.on('error', () => {
          logTargetResponse(status, url, null);
          callback();
        });
        decompressor.end(rawBody);
      } else {
        const body = rawBody.toString('utf-8');
        processBody(body);
        return callback();
      }
    });

    return callback();
  });

  proxy.listen({ port, host }, () => {
    logger.success(`代理服务器已启动: http://${host}:${port}`);
    logger.info('按 Ctrl+C 停止');
    logger.warn('如需拦截 HTTPS 请求，请信任以下 CA 证书:');
    logger.info(`  ${process.cwd()}/.http-mitm-proxy/certs/ca.pem`);
  });

  return proxy;
}
