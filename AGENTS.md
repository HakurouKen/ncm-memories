# AGENTS.md - NCM Memories

Guidelines for AI coding agents working in this repository.

## Project Overview

NetEase Cloud Music cache extractor CLI tool. Decrypts `.uc!` cache files, converts to MP3, fills ID3 tags, and downloads lyrics.

## Architecture

```
src/
├── index.ts   # Library entry point, re-exports from core and api
├── cli.ts     # CLI commands (extract, watch, start, stop), daemon management
├── core.ts    # Cache decryption, format detection, MP3 conversion, file processing
├── api.ts     # NetEase API (song info, lyrics), ID3 tagging, lyrics utils
└── logger.ts  # Logger class with colored output and timestamp support
```

### Module Responsibilities

| Module | Exports | Description |
|--------|---------|-------------|
| `core.ts` | `decryptCacheFile`, `detectAudioFormat`, `convertToMp3`, `processFile`, `getDefaultCacheDir`, `sanitizeFilename`, `CACHE_DIRS` | Core file processing logic |
| `api.ts` | `fetchSongInfo`, `fetchLyrics`, `mergeLyrics`, `lrcToPlainText`, `saveLyrics`, `writeId3Tags` | NetEase API and ID3 tagging |
| `logger.ts` | `Logger`, `createDaemonLogger` | Console logging with colors |
| `cli.ts` | (not exported) | CLI entry point |
| `index.ts` | Re-exports from core and api | Library public API |

## Commands

### Build & Run

```bash
pnpm install          # Install dependencies
pnpm build            # Build with tsdown -> dist/
pnpm start extract    # Run extract command
pnpm start watch      # Run watch command (foreground)
pnpm start start      # Start daemon (background)
pnpm start stop       # Stop daemon
```

### Testing

```bash
pnpm test                           # Run all tests
pnpm test:watch                     # Watch mode
pnpm test tests/core.test.ts        # Single test file
pnpm test -- -t "detects MP3"       # Run tests matching pattern
```

### Development

```bash
pnpm dev extract -c ./cache -o ./out    # Dev mode with tsx
pnpm start --help                        # CLI help
```

## Code Style

### 语言规范

- **注释**: 使用中文
- **控制台输出**: 使用中文
- **代码标识符**: 使用英文（变量名、函数名等）

### Imports

```typescript
// 1. Node.js 内置模块 - 使用 'node:' 前缀，使用默认导入别名
import cp from "node:child_process";
import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";

// 2. 外部依赖
import { Command } from "commander";
import * as cheerio from "cheerio";
import colors from "picocolors";

// 3. 本地模块（不带 .js 后缀 - 由打包器处理）
import { decryptCacheFile } from "./core";
import { fetchSongInfo, type SongInfo } from "./api";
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
- Strict mode enabled
- Export interfaces for public APIs
- Use `type` imports for type-only imports

```typescript
// Interface exports
export interface SongInfo {
  id: string;
  title: string;
  artists: string[];
}

// Type-only import
import { type SongInfo } from './api';
```

### Functions

- Prefer `async/await` over raw promises
- Use arrow functions for callbacks
- Early returns for error conditions
- Empty catch blocks for intentional error suppression

```typescript
// Good
export async function fetchData(id: string): Promise<Data> {
  if (!id) throw new Error('ID required');
  const res = await fetch(url);
  return res.json();
}

// Intentional suppression - no comment needed
await cleanup().catch(() => {});
```

### Naming

- `camelCase` for functions, variables, parameters
- `PascalCase` for interfaces, types, classes
- `UPPER_SNAKE_CASE` for constants
- Descriptive names, no abbreviations except common ones (id, url, res)

```typescript
const XOR_KEY = 0xa3;
const CACHE_DIRS: Record<string, string> = { ... };

function detectAudioFormat(data: Buffer): AudioFormat { ... }
async function processFile(filePath: string): Promise<Result> { ... }
```

### Error Handling

- Throw `Error` objects with descriptive messages
- Use try/catch at boundaries (API calls, file I/O)
- Fallback values for non-critical failures

```typescript
// Throw for unrecoverable
if (!cnt.length) throw new Error('歌曲未找到');

// Fallback for optional data
let info: SongInfo;
try {
  info = await fetchSongInfo(id);
} catch {
  info = { id, title: id, artists: ['Unknown'], album: 'Unknown', cover: '', year: '' };
}
```

## Testing Guidelines

### Test Structure

```typescript
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

describe('module', () => {
  // Setup/teardown for mocks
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

### Mock Patterns

```typescript
// Mock fetch responses
vi.mocked(fetch).mockResolvedValueOnce({
  ok: true,
  text: () => Promise.resolve('<html>...</html>')
} as Response);

// Temporary files for integration tests
const testDir = './tests/fixtures';
await mkdir(testDir, { recursive: true });
// ... test ...
await rm(testDir, { recursive: true, force: true });
```

## Key Dependencies

| Package | Purpose |
|---------|---------|
| `commander` | CLI framework |
| `chokidar` | File watching |
| `cheerio` | HTML parsing for song info |
| `node-id3` | ID3 tag writing |
| `picocolors` | Terminal colors |
| `user-agents` | Random user agent generation |
| `vitest` | Test framework |
| `tsdown` | Bundler (rolldown-based) |
| `tsx` | TypeScript execution for dev |

## External Requirements

- **FFmpeg** must be installed for audio conversion (FLAC/M4A → MP3)
- Node.js >= 18

## File Patterns

- Cache files: `{songId}-_-_{bitrate}-_-_{hash}.uc!`
- Output: `{artist} - {title}.mp3` + `{artist} - {title}.lrc`
- Filenames sanitized: `<>:"/\|?*` replaced with `_`
- PID file: `.ncm-memories.pid` (current directory, for daemon)
- Log file: `~/.ncm-memories.log` (default daemon log)
