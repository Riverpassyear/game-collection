# 游戏集锦

[![CI](https://github.com/Riverpassyear/game-collection/actions/workflows/ci.yml/badge.svg)](https://github.com/Riverpassyear/game-collection/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Windows 经典小游戏合集（Electron + React + TypeScript）：内置六款经典游戏，支持导入第三方小游戏，界面为 Win7 Aero 风格。

![游戏库](docs/screenshots/library.jpg)

![纸牌](docs/screenshots/solitaire.jpg)

![红心大战](docs/screenshots/hearts.jpg)

<p align="center">
  <img src="docs/screenshots/minesweeper.jpg" width="49%" alt="扫雷" />
  <img src="docs/screenshots/reversi.jpg" width="49%" alt="黑白棋" />
</p>
<p align="center">
  <img src="docs/screenshots/freecell.jpg" width="49%" alt="空当接龙" />
  <img src="docs/screenshots/spider.jpg" width="49%" alt="蜘蛛纸牌" />
</p>

> 当前源码版本 **v1.1.0**（数据目录、自动快照与全屏等新功能）。构建产物不提交到仓库；
> [Releases](https://github.com/Riverpassyear/game-collection/releases) 提供稳定版下载，也可本地构建。

## 下载

以下为最新稳定版 v1.0.0；v1.1.0 发布后会更新。

- 安装包：[GameCollection-1.0.0-x64.exe](https://github.com/Riverpassyear/game-collection/releases/download/v1.0.0/GameCollection-1.0.0-x64.exe)
- 免安装版：[GameCollection-1.0.0-win-unpacked.zip](https://github.com/Riverpassyear/game-collection/releases/download/v1.0.0/GameCollection-1.0.0-win-unpacked.zip)
- 五子棋示例包：[gomoku.zip](https://github.com/Riverpassyear/game-collection/releases/download/v1.0.0/gomoku.zip)（应用内「我的游戏 → 导入游戏包」）
- 校验值：[SHA256SUMS.txt](https://github.com/Riverpassyear/game-collection/releases/download/v1.0.0/SHA256SUMS.txt)

环境要求：Windows 10/11 x64。程序基于 Electron 45，**不支持 Windows 7**，Win7 经典游戏仅指玩法复刻。

## 功能

- 🃏 纸牌（Klondike）：拖拽/双击、抽 1 或抽 3、撤销、自动完成、计时与最高分；支持同局重开。
- ♥ 红心大战：四人对战 AI、顺时针出牌、传牌、跟花色与红桃规则、逐局计分与结算表格、上一墩回看、收牌动画。
- 💣 扫雷：初/中/高三档、首击安全、插旗、计时；失败后可重开同一雷盘或开新局。
- ⚫ 黑白棋：人机对战、合法落点提示、悔棋、终局比分。
- 🂠 空当接龙：8 列牌堆、4 空当格、自动收牌、撤销；移动失败会提示具体原因（非法顺子/空位不足）。
- 🕷 蜘蛛纸牌：单色/双色/四色、10 列、5 次发牌、自动收同花顺；支持同局重开。
- 🎮 游戏导入：zip 游戏包安装、本地文件夹开发模式、卸载与重装；失败时会指出具体字段或文件（如缺少 id、category 非法、entry 不存在）。
- 💾 自动存档：每局进度写入 `saves/<id>.json`，返回大厅后 Hero 显示「继续上局」，计时与步数一并恢复。
- 🛡 对局保护：有进度时退出先二次确认；窗口失焦时暂停计时；支持 F11 与标题栏全屏按钮。
- 🗂 数据管理：自定义数据目录（日志跟随迁移）、一键导出备份、整库重置、单游戏清零。
- 🧩 开放 SDK：评分、存档、读取设置、音效、退出等宿主能力（[规范](docs/game-package.md)）。
- 🔐 导入权限：manifest 的 `permissions` 在运行时强制校验（`score` / `storage`），越权请求会被拒绝并记录日志。
- 🪵 运行日志：安装/注册游戏包的过程写入 `logs/main.log`，设置页可一键打开。
- 🪟 Win7 Aero 风格界面：自绘标题栏、玻璃质感、统一的启动器与游戏内 HUD。
- 📦 轻量构建：打包仅保留 `zh-CN` / `en-US` 语言包并使用 maximum 压缩。

## 快速开始

环境要求：Node.js 22+、npm 10+。

```bash
npm install
npm run dev
```

如果终端里设置了 `ELECTRON_RUN_AS_NODE=1`，请使用 `npm run dev`（脚本会自动清除该变量），不要直接运行 `electron-vite dev`。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 开发模式（HMR） |
| `npm test` | 六款游戏规则、游戏包管理、数据目录与快照单元测试（83 项） |
| `npm run typecheck` | 主进程 / 渲染进程类型检查 |
| `npm run build` | 构建到 `out/` |
| `npm run dist` | 构建并生成 Windows NSIS 安装包与免安装版到 `release/` |
| `npm run pack:sample` | 将示例游戏打包为可导入的 zip（默认 `samples/welcome`） |
| `npm run pack:sample -- gomoku` | 打包五子棋示例包到 `samples/gomoku.zip` |

## 导入自己的游戏

1. 按 [docs/game-package.md](docs/game-package.md) 编写 `manifest.json` 与入口页面；
2. 应用内「我的游戏 → 导入游戏包」选择 zip，或「注册开发文件夹」直接指向源码目录；
3. 开发模式修改文件后重进游戏即可，卸载不会删除源码。

仓库内 `samples/welcome` 是一个完整的示例（星轨接球），首次启动会自动安装一次。
`samples/gomoku` 是五子棋示例源码，执行 `npm run pack:sample -- gomoku` 生成 zip 后可手动导入；
它不会被默认安装，也不会出现在内置游戏列表里。

五子棋示例的启发式评估思路参考了 AiringGo，但代码为独立实现。

## 目录

```
src/main        主进程（窗口 / IPC / 协议 / 游戏管理）
src/preload     contextBridge API
src/shared      共享类型与通道
src/renderer    启动器与内置游戏
samples/welcome 示例导入游戏
samples/gomoku  五子棋示例包源码
docs            游戏包开发规范
```

## 数据位置

- 开发模式：仓库内 `.dev-data/`（窗口状态、导入游戏、成绩与存档，已被 gitignore）。
- 正式安装：默认 `%APPDATA%/GameCollection`（ASCII 路径；旧版 `%APPDATA%/游戏集锦` 会在首次启动时自动迁移）。
- 自定义目录：在「设置 → 更改数据目录」选择一个空目录（或新目录），应用会复制现有数据并在重启后使用该目录；
  日志、游戏、成绩与存档会一起迁移，数据指针保存在默认目录的 `data-location.json`。
- 运行日志：`<数据目录>/logs/main.log`（超过 2 MB 自动轮转到 `main.old.log`）。

「设置」还提供「导出数据」（zip 备份）、「重置全部」（清空游戏/成绩/存档，保留日志与目录设置）与
每个游戏的「单游戏清零」。反馈安装或注册游戏包失败时，请附上日志中的 `install` 相关行。

## 打包说明

`electron-builder.yml` 中的 `electronDist: node_modules/electron/dist` 让打包复用 npm 已下载的 Electron，
避免再次访问 GitHub。产物：

- `release/win-unpacked/GameCollection.exe`：免安装版，解压即用；
- `release/GameCollection-<version>-x64.exe`：NSIS 安装包（可选安装目录、创建桌面/开始菜单快捷方式）。

仓库不提交 `release/`、安装包和 `samples/*.zip`。发布时请本地构建，或把构建产物上传到 GitHub Releases（不要提交进 git）。

当前未配置代码签名证书，安装包与 exe 为未签名状态；`signExecutable: false` 只跳过签名，
仍会通过 rcedit 写入应用名称与图标（`build/icon.ico`）。首次运行时 SmartScreen 可能提示
“发布者未知”，点「运行」即可；免安装版也可以用仓库根目录的 `启动游戏集锦.cmd` 启动。

### 启动路径说明

Chromium 的沙箱在少数 Windows 环境里对启动路径敏感（例如路径含中文/非 ASCII 字符，或放在
某些盘符），表现为双击后窗口一闪而过。若遇到这种情况，把项目和 exe 放到纯英文、C 盘的路径
再试；安装版默认装到 `%LOCALAPPDATA%\Programs\GameCollection`，一般不受影响。

用户数据默认位于 `%APPDATA%\GameCollection`，与安装位置无关；可在设置中改到其他目录。

## 版本历史

### v1.1.0

- 新增自定义数据目录（日志跟随）、导出备份、整库重置与单游戏清零。
- 每局自动快照，返回大厅后可「继续上局」，恢复牌局、计时与步数。
- 有进度时退出需确认；窗口失焦暂停计时；新增 F11 全屏与标题栏全屏按钮。
- 导入游戏 `permissions` 运行时强制校验；越权请求写入日志。
- 打包保留 `zh-CN` / `en-US` 语言包并使用 maximum 压缩。

### v1.0.0

- 应用图标与安装器图标（自绘扑克主题），安装版文件属性恢复为「游戏集锦」。
- 导入/注册游戏包失败时给出具体原因（字段、当前值、缺失文件），并写入运行日志。
- 设置页新增「打开日志」，`logs/main.log` 自动轮转。
- 版本号升至 1.0.0，作为首个稳定版发布。

### v0.2.0

- 新增红心大战、扫雷、黑白棋、空当接龙、蜘蛛纸牌五款内置游戏。
- 纸牌、空当接龙、蜘蛛纸牌、扫雷支持「同局重开」与「开始新游戏」。
- 红心大战重做筝形牌桌、实时分数、结算表格、上一墩回看与收牌动画，修正 A 的牌力与出牌顺序。
- 空当接龙增加容量/非法顺子提示，修正选牌与空列点击。
- 纸牌修复拖拽丢失导致的“整列拖动”，改进吸附与叠牌可读性。
- 新增五子棋示例游戏包。

### v0.1.0

- 首个公开版本：纸牌、游戏包导入机制、Win7 风格启动器。

## 贡献

欢迎提 Issue / PR。提交前请先跑：

```bash
npm run typecheck
npm test
```

## 开源协议

[MIT](LICENSE)。第三方依赖与示例素材的许可证见各自仓库。
