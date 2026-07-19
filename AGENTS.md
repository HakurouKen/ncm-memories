# AGENTS.md - NCM Memories

本仓库的 AI 编码代理指南。

## 项目概述

网易云音乐缓存提取 CLI 工具。解密 `.uc!` 缓存文件，转换为 MP3，填充 ID3 标签，下载歌词。

## 架构

```
src/
├── api.ts        # 网易云 API（歌曲信息、歌词）、ID3 标签、歌词工具
├── api.test.ts   # api.ts 的单元测试
├── cli.ts        # CLI 命令 (extract, watch, start, stop)，守护进程管理
├── core.ts       # 缓存解密、格式检测、MP3 转换、文件处理
├── core.test.ts  # core.ts 的单元测试
├── index.ts      # 库入口，重新导出 core 和 api
└── logger.ts     # 日志类，支持彩色输出和时间戳
```

### 模块职责

| 模块        | 导出                                                                                                                           | 说明                   |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------------------- |
| `core.ts`   | `decryptCacheFile`, `detectAudioFormat`, `convertToMp3`, `processFile`, `getDefaultCacheDir`, `sanitizeFilename`, `CACHE_DIRS` | 核心文件处理逻辑       |
| `api.ts`    | `fetchSongInfo`, `fetchLyrics`, `mergeLyrics`, `lrcToPlainText`, `saveLyrics`, `writeId3Tags`                                  | 网易云 API 和 ID3 标签 |
| `logger.ts` | `Logger`, `createDaemonLogger`                                                                                                 | 控制台日志             |
| `cli.ts`    | （不导出）                                                                                                                     | CLI 入口               |
| `index.ts`  | 重新导出 core 和 api                                                                                                           | 库公共 API             |

## 命令

### 构建和运行

```bash
pnpm install          # 安装依赖
pnpm build            # 使用 tsdown 构建 -> dist/
pnpm start extract    # 运行 extract 命令
pnpm start watch      # 运行 watch 命令（前台）
pnpm start start      # 启动守护进程（后台）
pnpm start stop       # 停止守护进程
```

### 测试

```bash
pnpm test                           # 运行所有离线测试
pnpm test:watch                     # 监听模式
pnpm test src/core.test.ts          # 单个测试文件
pnpm test -- -t "detects MP3"       # 运行匹配的测试
pnpm test:e2e                       # 构建后运行真实缓存与在线 API 的 E2E 测试
```

### 开发

```bash
pnpm dev extract -c ./cache -o ./out    # 使用 tsx 开发模式
pnpm start --help                        # CLI 帮助
```

## 代码风格

### 语言规范

**优先使用中文**：

- **注释**: 必须使用中文
- **控制台输出**: 必须使用中文
- **错误信息**: 必须使用中文
- **文档**: 必须使用中文
- **代码标识符**: 使用英文（变量名、函数名等）
- **Git 提交信息**: 使用中文描述

### 导入

```typescript
// 1. Node.js 内置模块 - 使用 'node:' 前缀，使用默认导入别名
import cp from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';

// 2. 外部依赖
import { Command } from 'commander';
import * as cheerio from 'cheerio';
import colors from 'picocolors';

// 3. 本地模块（不带 .js 后缀 - 由打包器处理）
import { decryptCacheFile } from './core';
import { fetchSongInfo, type SongInfo } from './api';
```

**Node.js 模块导入规则**:

- 始终使用 `node:` 前缀
- 使用默认导入而非解构: `import fs from "node:fs"` 而非 `import { readFileSync } from "node:fs"`
- promises API 使用 `fsp` 别名: `import fsp from "node:fs/promises"`
- 常用别名: `fs`, `fsp`, `path`, `os`, `crypto`, `cp`
- picocolors 使用 `colors` 别名

### TypeScript

- Target: ES2022
- Module: ESNext with Bundler resolution
- 启用严格模式
- 为公共 API 导出接口
- 类型导入使用 `type` 关键字

```typescript
// 接口导出
export interface SongInfo {
  id: string;
  title: string;
  artists: string[];
}

// 类型导入
import { type SongInfo } from './api';
```

### 函数

- 优先使用 `async/await` 而非原始 promises
- 回调使用箭头函数
- 错误条件提前返回
- 空 catch 块用于有意的错误抑制

```typescript
// 良好示例
export async function fetchData(id: string): Promise<Data> {
  if (!id) throw new Error('ID 必填');
  const res = await fetch(url);
  return res.json();
}

// 有意抑制 - 无需注释
await cleanup().catch(() => {});
```

### 命名

- `camelCase` 用于函数、变量、参数
- `PascalCase` 用于接口、类型、类
- `UPPER_SNAKE_CASE` 用于常量
- 描述性名称，除常用缩写外不使用缩写（id, url, res）

```typescript
const XOR_KEY = 0xa3;
const CACHE_DIRS: Record<string, string> = { ... };

function detectAudioFormat(data: Buffer): AudioFormat { ... }
async function processFile(filePath: string): Promise<Result> { ... }
```

### 错误处理

- 抛出带描述性消息的 `Error` 对象
- 在边界处使用 try/catch（API 调用、文件 I/O）
- 非关键失败使用回退值

```typescript
// 不可恢复时抛出
if (!cnt.length) throw new Error('歌曲未找到');

// 可选数据使用回退
let info: SongInfo;
try {
  info = await fetchSongInfo(id);
} catch {
  info = { id, title: id, artists: ['Unknown'], album: 'Unknown', cover: '', year: '' };
}
```

## 测试指南

### 测试布局

- 模块单元测试与被测试源码放在同一目录，统一命名为 `*.test.ts`，例如 `src/api.ts` 对应 `src/api.test.ts`
- 跨模块集成测试放在 `tests/integration/`
- 端到端测试放在 `tests/e2e/`
- 在线 E2E 与默认测试分离，通过 `pnpm test:e2e` 显式运行
- 用户提供的真实缓存放在 `tests/fixtures/live-cache/` 顶层；该目录被 Git 忽略，禁止提交其中的 `.uc!`、生成的音频或歌词
- `NCM_E2E_CACHE_DIR` 可指定用户真实缓存目录；未设置时使用当前平台默认目录
- 未设置 `NCM_E2E_CACHE_DIR` 时，默认缓存目录不存在或没有 `.uc!` 则跳过；显式配置的目录无效、不可读或为空时失败
- 真实缓存场景要求不同歌曲 ID 数等于生成的 MP3 数，且每个 MP3 可播放并具有基础 ID3；歌词和封面可选
- 在线金丝雀夹具不存在或为空时跳过；输入数必须等于 MP3 和 LRC 数，所有 MP3 均可播放并具有元数据、封面和歌词，同时拒绝 `Unknown` 降级占位符，但不比较预期内容
- 默认测试和在线 E2E 的发现范围分别由根目录的 `vitest.config.ts`、`vitest.e2e.config.ts` 配置

### 测试结构

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('module', () => {
  // mock 的 setup/teardown
  beforeEach(() => vi.stubGlobal('fetch', vi.fn()));
  afterEach(() => vi.unstubAllGlobals());

  it('does something specific', async () => {
    // Arrange
    const input = Buffer.from([0x49, 0x44, 0x33]);

    // Act
    const result = detectFormat(input);

    // Assert
    expect(result).toBe('mp3');
  });
});
```

### Mock 模式

```typescript
// Mock fetch 响应
vi.mocked(fetch).mockResolvedValueOnce({
  ok: true,
  text: () => Promise.resolve('<html>...</html>'),
} as Response);

// 生成型测试文件使用独立的系统临时目录
const testDir = await fsp.mkdtemp(path.join(os.tmpdir(), 'ncm-memories-test-'));
try {
  // ... 测试 ...
} finally {
  await fsp.rm(testDir, { recursive: true, force: true });
}
```

## 主要依赖

| 包            | 用途                    |
| ------------- | ----------------------- |
| `commander`   | CLI 框架                |
| `chokidar`    | 文件监听                |
| `cheerio`     | HTML 解析获取歌曲信息   |
| `node-id3`    | ID3 标签写入            |
| `picocolors`  | 终端颜色                |
| `user-agents` | 随机 User Agent 生成    |
| `vitest`      | 测试框架                |
| `tsdown`      | 打包器（基于 rolldown） |
| `tsx`         | 开发时 TypeScript 执行  |

## 外部依赖

- **FFmpeg** 必须安装用于音频转换（FLAC/M4A → MP3）
- Node.js >= 22

## 文件模式

- 缓存文件: `{songId}-_-_{bitrate}-_-_{hash}.uc!`
- 输出: `{artist} - {title}.mp3` + `{artist} - {title}.lrc`
- 文件名清理: `<>:"/\|?*` 替换为 `_`
- PID 文件: `.ncm-memories.pid`（当前目录，守护进程用）
- 日志文件: `~/.ncm-memories.log`（默认守护进程日志）
