# NCM Memories

提取网易云音乐缓存文件，自动转换为 MP3 并填充 ID3 标签和歌词。

> 本项目由 [opencode](https://github.com/anomalyco/opencode) + [oh-my-opencode](https://github.com/code-yeongyu/oh-my-opencode/) 生成。

## 功能

- 解密 `.uc!` 缓存文件（XOR 解密）
- 自动检测音频格式（MP3/FLAC/M4A）
- 非 MP3 格式自动转换为 MP3
- 自动获取歌曲信息并写入 ID3 标签（标题、艺术家、专辑、年份、封面、歌词）
- 下载歌词文件（支持翻译歌词合并）
- 支持后台守护进程模式

## 前置要求

- Node.js >= 18
- FFmpeg（用于音频格式转换）

## 安装

```bash
pnpm install && pnpm build
```

### 全局链接（可选）

链接到全局后可直接使用 `ncm-memories` 命令：

```bash
pnpm link --global
```

## 使用

```bash
# 一次性提取所有缓存
ncm-memories extract

# 指定缓存目录和输出目录
ncm-memories extract -c /path/to/cache -o /path/to/output

# 强制覆盖已存在的文件
ncm-memories extract -f

# 前台监听模式（实时处理新缓存）
ncm-memories watch

# 后台守护进程模式
ncm-memories start                    # 启动守护进程
ncm-memories stop                     # 停止守护进程
ncm-memories start -l ~/music.log     # 指定日志文件
```

> 未全局链接时，将 `ncm-memories` 替换为 `pnpm start` 即可。

## 命令

| 命令      | 说明                             |
| --------- | -------------------------------- |
| `extract` | 一次性提取所有缓存文件           |
| `watch`   | 前台监听缓存目录，实时处理新文件 |
| `start`   | 后台启动监听（守护进程）         |
| `stop`    | 停止后台监听                     |

### 通用选项

| 选项                  | 说明             | 默认值           |
| --------------------- | ---------------- | ---------------- |
| `-c, --cache <path>`  | 缓存目录         | 系统默认缓存目录 |
| `-o, --output <path>` | 输出目录         | `./output`       |
| `-f, --force`         | 覆盖已存在的文件 | `false`          |

### start 命令选项

| 选项               | 说明         | 默认值                |
| ------------------ | ------------ | --------------------- |
| `-l, --log <path>` | 日志文件路径 | `~/.ncm-memories.log` |

## 缓存目录

| 系统    | 路径                                                                      |
| ------- | ------------------------------------------------------------------------- |
| macOS   | `~/Library/Containers/com.netease.163music/Data/Caches/online_play_cache` |
| Windows | `%LOCALAPPDATA%\Netease\CloudMusic\Cache\Cache`                           |
| Linux   | `~/.cache/netease-cloud-music/CachedSongs`                                |

## 输出文件

- 音频: `{艺术家} - {标题}.mp3`
- 歌词: `{艺术家} - {标题}.lrc`

## 作为库使用

```typescript
import {
  decryptCacheFile,
  detectAudioFormat,
  convertToMp3,
  processFile,
  fetchSongInfo,
  fetchLyrics,
  writeId3Tags,
} from 'ncm-memories';

// 解密缓存文件
const { songId, bitrate, data } = await decryptCacheFile('path/to/file.uc!');

// 检测格式
const format = detectAudioFormat(data); // 'mp3' | 'flac' | 'm4a'

// 转换为 MP3
const mp3Buffer = await convertToMp3(data, format);

// 获取歌曲信息
const info = await fetchSongInfo(songId);

// 获取歌词
const lyrics = await fetchLyrics(songId);

// 写入 ID3 标签
const tagged = await writeId3Tags(mp3Buffer, {
  title: info.title,
  artist: info.artists.join(', '),
  album: info.album,
  year: info.year,
});
```

## 测试环境

仅在以下环境测试通过：

- **平台**: macOS
- **网易云音乐客户端**: 3.1.3 (Build: 3092) Patch: edc6c38

其他平台或客户端版本可能存在兼容性问题。

## 免责声明

本项目仅供学习和研究使用。请支持正版音乐，尊重版权。

- 本工具仅处理用户本地已缓存的音频文件
- 使用本工具产生的任何法律责任由使用者自行承担
- 请勿将本工具用于任何商业用途或侵犯版权的行为

## 许可证

MIT
