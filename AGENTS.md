# AGENTS.md

## 语言

- 注释、文档、面向用户的控制台输出和错误信息必须使用中文。
- 代码标识符使用英文。
- Git 提交说明使用中文；Conventional Commit 的类型和作用域可保留英文。

## 导入

- Node.js 内置模块使用 `node:` 前缀和默认导入；常用别名为 `cp`、`fs`、`fsp`、`path`、`os`、`crypto`。
- `node:fs/promises` 使用 `fsp`，`picocolors` 使用 `colors`。
- 导入顺序为 Node.js 内置模块、外部依赖、本地模块；本地模块不带 `.js` 后缀。
- 仅作为类型使用的导入必须添加 `type`。

## 测试资产

- 生成型测试和在线 E2E 必须使用独立的系统临时目录，并在 `finally` 中清理；成功、失败或超时后均不得保留产物。
- 真实 `.uc!` 仅可放在 `tests/fixtures/live-cache/` 顶层，禁止提交真实缓存、生成的音频或歌词。
