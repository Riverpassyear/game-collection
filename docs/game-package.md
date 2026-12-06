# 游戏包开发规范（API v1）

游戏集锦支持通过 **zip 游戏包** 或 **本地文件夹（开发模式）** 导入第三方小游戏。
导入的游戏运行在独立的 `<iframe sandbox>` 中，无法直接访问文件系统或 Node.js，
所有能力都通过宿主注入的 `window.Arcade` SDK 提供。

## 1. 目录结构

一个最小的游戏包：

```
my-game/
├─ manifest.json      # 必需
├─ index.html         # 入口页面，可引用同目录下的 js/css/图片
├─ icon.svg           # 可选，卡片图标
└─ assets/...
```

- 入口及所有资源必须使用**相对路径**，不能访问包目录以外的文件。
- zip 包既可以是「根目录直接放 manifest.json」，也可以整体套一个唯一子目录。
- 体积限制：解压后 ≤ 80 MB，文件数 ≤ 800。
- 不支持 Node.js、Electron API、网络请求（CSP 已禁止 `connect-src`）。

## 2. manifest.json

```json
{
  "id": "my-game",
  "name": "我的小游戏",
  "version": "1.0.0",
  "description": "一句话介绍（可选，≤300 字）",
  "author": "作者名（可选）",
  "entry": "index.html",
  "icon": "icon.svg",
  "category": "puzzle",
  "apiVersion": 1,
  "permissions": ["storage", "score"]
}
```

| 字段 | 必需 | 说明 |
| --- | --- | --- |
| `id` | 是 | 2–64 位小写字母、数字、`.`、`-`；全局唯一；`solitaire` 等内置 id 保留 |
| `name` | 是 | 1–40 字，显示在卡片上 |
| `version` | 是 | 语义化版本，如 `1.0.0` |
| `entry` | 是 | 入口 HTML，相对路径 |
| `icon` | 否 | 包内图标，建议 SVG 或 PNG |
| `category` | 否 | `cards` / `puzzle` / `board` / `classic` / `other` |
| `apiVersion` | 是 | 当前固定为 `1` |
| `permissions` | 否 | 目前支持 `storage`、`score` |
| `minAppVersion` | 否 | 要求的最低应用版本，如 `0.1.0` |

## 3. Arcade SDK

SDK 会由宿主自动注入到入口页面 `<head>`，无需自行引入。所有方法返回 Promise。

```js
const info = await Arcade.ready()
// { gameId, settings: { sound, locale }, bestScore, stats }

Arcade.gameId                  // 当前游戏 id
Arcade.settings.sound          // 宿主音效开关
Arcade.bestScore               // 已缓存的最高分

await Arcade.submitScore(120)  // 或 { score, won, timeSec }
// → { best, isNewBest }
await Arcade.getBestScore()    // → { best }

await Arcade.save({ level: 3 })     // 任意可 JSON 序列化数据，≤ 1 MB
const data = await Arcade.load()    // → 之前保存的数据，或 null

const settings = await Arcade.getSettings()
const off = Arcade.onSettingsChange((next) => { /* 响应音效开关 */ })

Arcade.playSound('click')      // click | card | win | error
await Arcade.exit()            // 关闭游戏，回到大厅
```

建议流程：

1. 页面加载后调用 `Arcade.ready()`，读取最高分与设置；
2. 用 `Arcade.playSound()` 播放反馈音，尊重 `settings.sound`；
3. 一局结束时调用 `Arcade.submitScore()`；
4. 需要断点续玩时使用 `save` / `load`；
5. 提供「返回大厅」按钮调用 `Arcade.exit()`（宿主也支持 Esc 退出）。

## 4. 导入与调试

- **正式安装**：应用内「我的游戏 → 导入游戏包」，选择 zip。
- **开发模式**：选择「导入文件夹」，直接指向源码目录；修改文件后重新进入游戏即可生效，卸载不会删除源码。
- **手动打包示例**：`npm run pack:sample` 会生成 `samples/welcome.zip`。
- 数据目录（存档、已安装游戏、统计）：应用内「设置 → 数据与备份」，可打开、迁移或导出。

## 5. 安全边界

- iframe 使用 `sandbox="allow-scripts allow-same-origin allow-pointer-lock allow-modals"`，
  没有 `allow-top-navigation`，无法跳转或替换宿主页面。
- 自定义协议 `arcade-game://` 只读取已安装游戏目录内的文件，拒绝路径穿越。
- 页面 CSP 仅允许内联脚本/样式与同包资源，禁止外部网络请求。
- 游戏回调（ready / score / save / load / settings / sound / exit）均在主进程校验来源；
  渲染层还要求 `event.source` 必须等于当前 iframe 的 `contentWindow`，其他窗口无法冒充。
- `permissions` 在运行时强制校验：`submitScore` / `getBestScore` 需要 `score`，`save` / `load`
  需要 `storage`，越权调用直接返回错误并写入运行日志。
- 游戏运行在 sandbox iframe 内，不能直接访问 Node.js、文件系统或宿主的 `window`；
  除自定义协议提供的包内只读资源外，没有网络能力。
