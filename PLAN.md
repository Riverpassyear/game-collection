# 游戏集锦 · 开发方案

> 桌面端小游戏合集：内置 Windows 经典游戏，并提供可扩展的游戏导入机制。
> 方案版本 v1.0（2026-12-04），记录已确认的决策与当前进度。

## 1. 目标与范围

**核心目标**

1. 复刻 Win7 经典游戏体验，首批落地**纸牌（Klondike）**；后续红心大战、扫雷、黑白棋等按同一套 UI/引擎规范扩展。
2. 提供**通用导入机制**：第三方小游戏以 zip 包或本地文件夹导入，即刻出现在游戏库并可直接游玩。

**首版范围（已确认）**

- 平台：Windows 10 / 11（x64），使用最新 Electron，不为 Win7 实机做兼容。
- 游戏：纸牌完整可玩 + 内置面板类游戏占位入口。
- 导入：zip 安装、文件夹开发模式、卸载、图标、元信息、评分/存档/设置桥接。
- 界面：简体中文，Win7 Aero 玻璃质感。

**非目标（首版不做）**

- 联网对战、账号、排行榜服务端、自动更新、多语言。

## 2. 技术选型

| 领域 | 选择 | 理由 |
| --- | --- | --- |
| 壳 | Electron 45 + electron-vite 6 | 渲染层开发体验好，打包链路成熟 |
| UI | React 19 + TypeScript 5.9 | 组件化，类型安全 |
| 构建 | Vite 7 | 快，插件生态稳定 |
| 打包 | electron-builder（NSIS + x64） | 一键安装包，支持中文快捷方式 |
| 测试 | Vitest（规则引擎单测） | 与 Vite 同栈，启动快 |
| 样式 | 原生 CSS + 设计变量 | 无 UI 库依赖，精确还原 Aero 质感 |

运行时依赖仅 `adm-zip`；图标全部自绘 SVG；不联网、无遥测。

## 3. 架构

```
主进程 (Node)
├─ JsonStore            原子写 JSON（window-state / settings / scores / installed）
├─ GameManager          安装、卸载、manifest 校验、zip 解压与路径安全
├─ arcade-game:// 协议   服务已安装游戏的静态资源，注入 CSP 与 Arcade SDK
├─ IPC                  games / settings / stats / arcade / app / window
└─ BrowserWindow        frameless，contextIsolation + sandbox

预加载 (preload)
└─ contextBridge → window.arcadeHost

渲染进程 (React)
├─ TitleBar / Sidebar / Library / PlayView / Settings / About / Toasts
├─ 内置游戏（同一 React 树，组件注册表）
└─ ImportedGame：sandbox iframe + postMessage 桥
```

**内置游戏**：`games/registry.tsx` 注册组件、图标、强调色；游戏本身与宿主通过 props 交互。
**导入游戏**：`<iframe src="arcade-game://<id>/<entry>">`，只允许脚本、同源、指针锁定、模态框；
SDK 通过 `postMessage` 请求宿主能力，主进程二次校验来源。

### 3.1 游戏包规范（摘要）

- `manifest.json`：`id / name / version / entry / apiVersion=1 / icon? / category? / permissions?`
- zip ≤ 80 MB、≤ 800 个文件，拒绝路径穿越；根目录或唯一子目录均可。
- 安装到 `%APPDATA%/GameCollection/games/<id>`；文件夹模式只登记路径，便于开发。
- 开发模式的运行数据在仓库 `.dev-data/`，打包后使用 `%APPDATA%/GameCollection`（旧目录 `游戏集锦` 首次启动自动迁移）。
- 详见 [docs/game-package.md](docs/game-package.md)。

### 3.2 安全边界

- 游戏 iframe 无 Node、无 `allow-top-navigation`，CSP 禁止外部网络与 `connect-src`。
- 自定义协议按安装记录解析，路径必须落在游戏目录内。
- IPC 校验 `event.sender` 与窗口一致；存档 ≤ 1 MB；分数做上下界裁剪。

## 4. 目录结构

```
src/
├─ main/           主进程：窗口、IPC、协议、游戏管理、存储
├─ preload/        contextBridge API
├─ shared/         类型与 IPC 通道常量
└─ renderer/src/
   ├─ components/  标题栏、侧栏、游戏库、导入容器、设置/关于/确认弹窗
   ├─ games/       内置游戏注册表 + solitaire 引擎/UI
   ├─ lib/         音效
   └─ styles/      全局 Aero 主题
samples/welcome/   示例导入游戏（星轨接球）
scripts/           dev 启动器、示例打包
docs/              游戏包规范
```

## 5. 实施阶段与进度

| 阶段 | 内容 | 状态 |
| --- | --- | --- |
| 0 | 方案、目录、脚手架、依赖 | ✅ |
| 1 | 主进程：窗口、存储、游戏管理、协议、IPC、预加载 | ✅ |
| 2 | 启动器 UI：标题栏、侧栏、游戏库、设置/关于 | ✅ |
| 3 | 纸牌：引擎、规则单测、拖拽 UI、胜利结算 | ✅ |
| 4 | 导入链路：zip/文件夹安装、iframe 运行、SDK、示例游戏 | ✅ |
| 5 | 构建与实机验证：typecheck、25 项单测、electron-vite build、启动/导入冒烟 | ✅ |
| 6 | 打包：NSIS 安装包 + 免安装版（未签名、默认 Electron 图标） | ✅ |
| 7 | 应用图标与签名、红心大战、扫雷、黑白棋 | ⏳ |

## 6. 验收标准

- `npm run typecheck` 与 `npm test` 全绿。
- 纸牌可完成发牌、拖动、双击上牌、撤销、自动完成与胜利结算，窗口缩放不破版。
- zip 与文件夹均可导入，卡片显示名称/版本/来源；导入游戏能读设置、存最高分、存档、退出。
- 非法 manifest、越界路径、超限体积被拒绝且提示明确。
- `npm run build` 成功，开发模式可正常启动窗口。

## 7. 风险与对策

| 风险 | 对策 |
| --- | --- |
| iframe 与宿主通信时序 | SDK 自动注入 head；15 秒超时；`ready()` 幂等 |
| 游戏包携带恶意路径/超大文件 | 统一 normalize + resolve 校验 + 体积/数量上限 |
| 中文路径与打包 | electron-builder 产物用 ASCII 名，快捷方式用中文；开发脚本不依赖 shell 编码 |
| 无 GPU/远程桌面下卡顿 | 纸牌纯 DOM/CSS；导入游戏自行负责 Canvas 性能 |
| Electron 二进制下载慢 | 使用 npmmirror 镜像下载并按 SHA256 校验 |

## 8. 运行

```bash
npm install          # 安装依赖
npm run dev          # 开发模式（自动清理 ELECTRON_RUN_AS_NODE）
npm test             # 规则单测
npm run typecheck    # 类型检查
npm run build        # 产出 out/
npm run dist         # 生成 Windows 安装包（release/）
npm run pack:sample  # 打包示例游戏 samples/welcome.zip
```
