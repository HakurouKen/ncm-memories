import https from 'node:https';
import { describe, it, expect, afterEach, beforeAll, afterAll } from 'vitest';
import { run } from './run';
import type { Proxy as MitmProxy } from 'http-mitm-proxy';
import type { Server } from 'node:https';

describe('run', () => {
  let proxy: MitmProxy | null = null;
  let httpsServer: Server | null = null;
  let httpsPort: number;

  beforeAll(async () => {
    const { generateCertificate } = await import('./run.test.utils');
    const { key, cert } = generateCertificate();

    httpsServer = https.createServer({ key, cert }, (req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ path: req.url }));
    });

    await new Promise<void>((resolve) => {
      httpsServer!.listen(0, '127.0.0.1', () => {
        httpsPort = (httpsServer!.address() as { port: number }).port;
        resolve();
      });
    });
  });

  afterAll(async () => {
    if (httpsServer) {
      await new Promise<void>((resolve) => {
        httpsServer!.close(() => resolve());
      });
    }
  });

  afterEach(async () => {
    if (proxy) {
      await new Promise<void>((resolve) => {
        try {
          proxy!.close();
        } catch {
          /* proxy already closed */
        }
        setTimeout(resolve, 50);
      });
      proxy = null;
    }
  });

  it('should start server on specified port', async () => {
    const port = '18080';
    proxy = await run({ port, host: '127.0.0.1' });

    expect(proxy).not.toBeNull();
    expect(proxy!.httpPort).toBe(18080);
  });

  it('should tunnel non-target HTTPS requests', async () => {
    const port = '18081';
    proxy = await run({ port, host: '127.0.0.1' });

    const { ProxyAgent } = await import('undici');
    const agent = new ProxyAgent({
      uri: `http://127.0.0.1:${port}`,
      requestTls: { rejectUnauthorized: false },
    });

    const response = await fetch(`https://127.0.0.1:${httpsPort}/test`, {
      method: 'GET',
      // @ts-expect-error - Node.js fetch supports proxy via dispatcher
      dispatcher: agent,
    });

    expect(response.status).toBe(200);
    const body = (await response.json()) as { path: string };
    expect(body.path).toBe('/test');
  });
});
