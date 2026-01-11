# AGENTS.md

**NCM Memories** - 网易云音乐歌曲下载与信息抓取工具

## 技术栈

- **运行时**: Node.js >= 20.0.0
- **语言**: TypeScript 5.6+
- **模块**: 纯 ESM (`"type": "module"`)
- **包管理器**: pnpm >= 9.0.0

### 核心依赖

| 依赖              | 用途                     |
| ----------------- | ------------------------ |
| `commander`       | CLI 框架                 |
| `picocolors`      | 终端颜色 (轻量)          |
| `http-mitm-proxy` | HTTPS 代理拦截           |
| `cheerio`         | HTML 解析 (歌曲信息抓取) |
| `node-id3`        | MP3 ID3 标签写入         |
| `user-agents`     | 随机 User-Agent 生成     |

### 开发工具

- `tsdown` - 打包工具 (基于 Rolldown)
- `tsx` - TypeScript 执行 (无需 .js 扩展名)
- `vitest` - 测试框架
- `eslint` + `prettier` - 代码质量
- `husky` + `lint-staged` - Git hooks

## 项目结构

```
src/
├── index.ts              # CLI 入口，命令定义
├── commands/
│   ├── run.ts            # 代理服务器命令
│   ├── info.ts           # 歌曲信息查询命令
│   ├── lyric.ts          # 歌词获取命令
│   └── *.test.ts         # 测试文件
└── utils/
    ├── crypto.ts         # 网易云 API 加密 (weapi)
    ├── song.ts           # 歌曲信息/歌词获取
    ├── download.ts       # 歌曲下载、格式转换、ID3 写入
    ├── logger.ts         # 日志系统
    └── *.test.ts         # 测试文件
```

## CLI 命令

| 命令         | 说明                                  |
| ------------ | ------------------------------------- |
| `run`        | 启动 HTTPS 代理，拦截并下载播放的歌曲 |
| `info <id>`  | 查询歌曲详细信息                      |
| `lyric <id>` | 获取歌曲歌词 (支持原始 LRC / 纯文本)  |

## 关键约定

### 模块导入

**重要**: 纯 ESM，导入时**不加文件扩展名**:

```typescript
// 正确
import { run } from './commands/run';

// 错误
import { run } from './commands/run.js';
```

原因:

- `tsx` 无需扩展名即可处理 TypeScript
- `tsdown` 会在构建输出中添加 `.js`
- tsconfig.json 中配置了 `"moduleResolution": "bundler"`

### 代码风格

- 分号: **必须**
- 引号: **单引号**
- 缩进: **2 空格**
- 尾逗号: **ES5 风格**

### 测试

- 文件: `*.test.ts` 或 `*.spec.ts`
- 测试文件放在源文件旁边
- 使用 `vitest` 的 `describe`, `it`, `expect`

### CLI 命令模式

命令定义统一放在 `src/index.ts`，功能函数放在 `src/commands/*.ts`:

```typescript
// src/commands/example.ts - 只导出功能函数
export interface ExampleOptions {
  id: string;
}

export async function run(options: ExampleOptions): Promise<void> {
  // 实现
}

// src/index.ts - 定义命令
program
  .command('example <id>')
  .description('示例命令')
  .option('-o, --option <value>', '选项说明', '默认值')
  .action(async (id, cliOptions) => {
    await runExampleCommand({ id, ...cliOptions });
  });
```

### 终端颜色

使用 `picocolors`:

```typescript
import colors from 'picocolors';

colors.red('错误');
colors.green('成功');
colors.yellow('警告');
colors.blue('信息');
colors.bold('粗体');
colors.dim('暗淡');
```

### 网易云 API 加密

使用 `src/utils/crypto.ts` 中的 `encryptWeapi` 函数:

```typescript
import { encryptWeapi } from '../utils/crypto';

const data = encryptWeapi({ id: '123', lv: -1 });
// data.params 和 data.encSecKey 用于 POST 请求
```

## 开发流程

```bash
pnpm dev [command]        # 运行 CLI
pnpm build                # 构建 (ESM 输出)
pnpm test                 # 测试
pnpm lint / pnpm lint:fix # 代码检查
pnpm format               # 格式化
```

## 常见任务

### 添加新命令

1. 创建 `src/commands/my-command.ts`，导出 `run` 函数和 `Options` 接口
2. 在 `src/index.ts` 中定义命令并调用功能函数
3. 添加测试: `src/commands/my-command.test.ts`

### 添加依赖

```bash
pnpm add <package>        # 生产依赖
pnpm add -D <package>     # 开发依赖
```

## 架构决策

| 选择                      | 原因                         |
| ------------------------- | ---------------------------- |
| `tsx` 而非 `ts-node`      | 无需扩展名，ESM 支持好，更快 |
| `tsdown` 而非 `tsup`      | 基于 Rolldown，更快，更现代  |
| `picocolors` 而非 `chalk` | 更小 (14 vs 42 kB)，零依赖   |
| `cheerio` 而非 `jsdom`    | 更轻量，足够解析网页         |
| 纯 ESM                    | Web 标准，面向未来           |

## 外部依赖

- **ffmpeg**: 非 MP3 格式转换时需要，需用户自行安装
