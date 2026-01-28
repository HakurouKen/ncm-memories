# NCM Memories

提取网易云音乐缓存文件，自动转换为 MP3 并填充 ID3 标签和歌词。

## 前置要求

- Node.js >= 18
- FFmpeg

## 安装

```bash
pnpm install && pnpm build
```

## 使用

```bash
# 一次性提取
pnpm start extract

# 指定目录
pnpm start extract -c /path/to/cache -o /path/to/output

# 后台监听
pnpm start watch
```

## 缓存目录

| 系统 | 路径 |
|------|------|
| macOS | ~/Library/Containers/com.netease.163music/Data/Caches/online_play_cache |
| Windows | %LOCALAPPDATA%\Netease\CloudMusic\Cache\Cache |
| Linux | ~/.cache/netease-cloud-music/CachedSongs |

## 许可证

MIT
