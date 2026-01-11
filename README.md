# NCM Memories

保存你的云音乐听歌历史。

> 本项目由 [OpenCode](https://github.com/anomalyco/opencode) + [oh-my-opencode](https://github.com/code-yeongyu/oh-my-opencode) vibe coding 生成。

## 功能

- 通过 HTTPS 代理拦截网易云音乐播放请求，自动下载歌曲
- 自动写入 ID3 标签 (标题、歌手、专辑、封面)
- 自动保存 LRC 歌词文件
- 查询歌曲详细信息
- 获取歌词 (支持翻译、罗马音)

## 安装

```bash
pnpm install
```

### 外部依赖

如需下载非 MP3 格式的歌曲，需要安装 [ffmpeg](https://ffmpeg.org/download.html)。

## 使用

### 代理模式 (自动下载)

启动 HTTPS 代理服务器，配置设备代理后播放歌曲即可自动下载：

```bash
# 启动代理服务器 (默认端口 9163)
pnpm dev run

# 指定端口和地址
pnpm dev run -p 9090 -H 0.0.0.0

# 指定下载目录
pnpm dev run -o ~/Music

# 设置日志级别
pnpm dev run -l trace
```

首次运行后，需要信任 CA 证书才能拦截 HTTPS 请求：

- 证书路径: `.http-mitm-proxy/certs/ca.pem`

### 查询歌曲信息

```bash
pnpm dev info <歌曲ID>

# 示例
pnpm dev info 1824020873
```

输出：

```
歌曲: Beautiful World
  ID: 1824020873
  歌手: 宇多田ヒカル
  专辑: One Last Kiss
  发布日期: 2021-03-09
  封面: https://...
```

### 获取歌词

```bash
# 输出纯文本歌词
pnpm dev lyric <歌曲ID>

# 输出原始 LRC 格式 (带时间戳)
pnpm dev lyric <歌曲ID> --raw

# 同时输出翻译
pnpm dev lyric <歌曲ID> --translation

# 同时输出罗马音
pnpm dev lyric <歌曲ID> --romaji

# 组合使用
pnpm dev lyric <歌曲ID> -r -t -R
```

## 开发

```bash
# 开发模式运行
pnpm dev [command]

# 构建项目
pnpm build

# 运行测试
pnpm test

# 代码检查
pnpm lint

# 代码格式化
pnpm format
```

## 构建后使用

```bash
pnpm build
node dist/index.js run
node dist/index.js info 1824020873
node dist/index.js lyric 1824020873
```

## License

MIT
