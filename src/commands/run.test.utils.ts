import { execSync } from 'node:child_process';
import { mkdtempSync, rmSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export function generateCertificate(): { key: string; cert: string } {
  const tempDir = mkdtempSync(join(tmpdir(), 'cert-'));
  const keyPath = join(tempDir, 'key.pem');
  const certPath = join(tempDir, 'cert.pem');

  try {
    execSync(
      `openssl req -x509 -newkey rsa:2048 -keyout ${keyPath} -out ${certPath} -days 1 -nodes -subj "/CN=localhost" -addext "subjectAltName=IP:127.0.0.1" 2>/dev/null`,
      { stdio: 'pipe' }
    );

    return {
      key: readFileSync(keyPath, 'utf-8'),
      cert: readFileSync(certPath, 'utf-8'),
    };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}
