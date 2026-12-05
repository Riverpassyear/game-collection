# 游戏集锦

Windows 经典小游戏合集（Electron + React + TypeScript），内置六款经典游戏，并支持导入第三方小游戏。

![游戏库](docs/screenshots/library.jpg)

![纸牌](docs/screenshots/solitaire.jpg)

![红心大战](docs/screenshots/hearts.jpg)

> 状态：可运行的原型 / 首个开源版本。安装包与打包产物不提交到仓库，请从 Releases 或本地构建获取。

## 功能

- 🃏 纸牌（Klondike）：拖拽/双击、抽 1 或抽 3、撤销、自动完成、计时与最高分；支持同局重开。
- ♥ 红心大战：四人对战 AI、传牌、跟花色与红桃规则、逐局计分与结算表格。
- 💣 扫雷：初/中/高三档、首击安全、插旗、计时；失败后可重开同一雷盘。
- ⚫ 黑白棋：人机对战、合法落点提示、悔棋、终局比分。
- 🂠 空当接龙：8 列牌堆、4 空当格、自动收牌、撤销；移动失败会提示空位不足。
- 🕷 蜘蛛纸牌：单色/双色/四色、10 列、5 次发牌、自动收同花顺；支持同局重开。
- 🎮 游戏导入：zip 游戏包安装、本地文件夹开发模式、卸载与重装。
- 🧩 开放 SDK：评分、存档、读取设置、音效、退出等宿主能力（[规范](docs/game-package.md)）。
- 🪟 Win7 Aero 风格界面：自绘标题栏、玻璃质感、深浅一致的启动器与游戏内 HUD。
- 🔒 安全运行：导入游戏在 sandbox iframe 中运行，自定义协议 + CSP 隔离。

## 快速开始

环境要求：Node.js 22+、npm 10+、Windows 10/11（x64）。

```bash
npm install
npm run dev
```

如果终端里设置了 `ELECTRON_RUN_AS_NODE=1`，请使用 `npm run dev`（脚本会自动清除该变量），
不要直接运行 `electron-vite dev`。

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `npm run dev` | 开发模式（HMR） |
| `npm test` | 六款游戏规则 + 游戏包管理单元测试（73 项） |
| `npm run typecheck` | 主进程 / 渲染进程类型检查 |
| `npm run build` | 构建到 `out/` |
| `npm run dist` | 构建并生成 Windows NSIS 安装包到 `release/` |
| `npm run pack:sample` | 将示例游戏打包为可导入的 zip（默认 `samples/welcome`） |
| `npm run pack:sample -- gomoku` | 打包五子棋示例包到 `samples/gomoku.zip` |

## 导入自己的游戏

1. 按 [docs/game-package.md](docs/game-package.md) 编写 `manifest.json` 与入口页面；
2. 应用内「我的游戏 → 导入游戏包」选择 zip，或「注册开发文件夹」直接指向源码目录；
3. 开发模式修改文件后重进游戏即可，卸载不会删除源码。

仓库内 `samples/welcome` 是一个完整的示例（星轨接球），首次启动会自动安装一次。
`samples/gomoku` 是五子棋示例源码，执行 `npm run pack:sample -- gomoku` 生成 zip 后可手动导入；
它不会被默认安装，也不会出现在内置游戏列表里。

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

开发模式：仓库内 `.dev-data/`（窗口状态、导入游戏、成绩与存档都在这里，已被 gitignore）
正式安装：`%APPDATA%/GameCollection`（ASCII 路径；旧版的 `%APPDATA%/游戏集锦` 会在首次启动时自动迁移）。
应用内「设置 → 打开数据目录」可直接打开。

## 打包说明

`electron-builder.yml` 里的 `electronDist: node_modules/electron/dist` 让打包复用 npm 已下载的 Electron，
避免再次访问 GitHub。产物：

- `release/win-unpacked/GameCollection.exe`：免安装版，解压即用；
- `release/GameCollection-<version>-x64.exe`：NSIS 安装包（可选安装目录、创建桌面/开始菜单快捷方式）。

当前仓库不提交 `release/`、安装包和 `samples/*.zip`；发布时请自行构建，或把构建产物上传到
GitHub Releases（不要提交进 git）。打包复用 `electronDist: node_modules/electron/dist`，
避免再次下载 Electron。

当前未配置代码签名证书，安装包与 exe 为未签名状态；`signAndEditExecutable: false` 会跳过
rcedit 与签名，因此 Windows 文件属性里仍显示 Electron 的默认元数据和图标。首次运行时
SmartScreen 可能提示“发布者未知”，点「运行」即可；免安装版也可以用仓库根目录的
`启动游戏集锦.cmd` 启动。

### 启动路径说明

Chromium 的沙箱在少数 Windows 环境里对启动路径敏感（例如路径含中文/非 ASCII 字符，或放在
某些盘符），表现为双击后窗口一闪而过。若遇到这种情况，把项目和 exe 放到纯英文、C 盘的路径
再试；安装版默认装到 `%LOCALAPPDATA%\Programs\GameCollection`，一般不受影响。

用户数据固定位于 `%APPDATA%\GameCollection`，与安装位置无关。

## 贡献

欢迎提 Issue / PR。提交前请先跑：

```bash
npm run typecheck
npm test
```

## 开源协议

[MIT](LICENSE)。第三方依赖与示例素材的许可证见各自仓库；五子棋示例的启发式评估思路参考了
AiringGo，但代码为独立实现。



