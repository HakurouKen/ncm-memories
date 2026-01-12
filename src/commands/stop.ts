import fs from 'node:fs';
import colors from 'picocolors';
import { PID_FILE, getPidFilePath } from './run';

function isProcessRunning(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function readPidFile(): number | null {
  const pidFilePath = getPidFilePath();
  if (!fs.existsSync(pidFilePath)) {
    return null;
  }

  const content = fs.readFileSync(pidFilePath, 'utf-8').trim();
  const pid = parseInt(content, 10);
  return isNaN(pid) ? null : pid;
}

function removePidFile(): void {
  try {
    fs.unlinkSync(getPidFilePath());
  } catch {
    /* ignore */
  }
}

export async function run(): Promise<void> {
  const pid = readPidFile();

  if (pid === null) {
    console.log(
      `${colors.yellow('⚠')} 代理服务器未在运行 (未找到 ${PID_FILE})`
    );
    return;
  }

  if (!isProcessRunning(pid)) {
    console.log(
      `${colors.yellow('⚠')} 代理服务器未在运行 (PID ${pid} 不存在，清理残留文件)`
    );
    removePidFile();
    return;
  }

  try {
    process.kill(pid, 'SIGTERM');
    console.log(`${colors.green('✔')} 已停止代理服务器 (PID: ${pid})`);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'unknown';
    console.error(`${colors.red('✖')} 停止代理服务器失败: ${message}`);
    process.exit(1);
  }
}
