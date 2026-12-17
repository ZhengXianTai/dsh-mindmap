# 发布到 DSH 插件市场

DSH 的插件市场（`dshmarket`）本身**不接收投稿**。它每次打开时读取
[awesome-dsh-plugin](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin)
生成的目录；上架的唯一入口是向这个目录仓库提一个 PR，添加**一个**
`data/plugins/<owner>__<repo>.yml`。

官方规则以该仓库的
[contributing.md](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md)
为准。

---

## 0. 本插件的发布身份

| 项目 | 值 |
|---|---|
| GitHub 仓库 | <https://github.com/ZhengXianTai/dsh-mindmap> |
| 市场展示名 | `ZhengXianTai/dsh-mindmap` |
| npm 包名 | `@zhengxiantai/dsh-mindmap` |
| 目录条目文件 | `data/plugins/ZhengXianTai__dsh-mindmap.yml` |
| 安装命令 | `dsh plugin --profile web add @zhengxiantai/dsh-mindmap` |

**为什么 npm 要加 scope：** unscoped 的 `dsh-mindmap` 已被
`guhanfei-ai/dsh-mindmap` 占用，不能重复发布。市场搜索用的是目录条目的
`name: ZhengXianTai/dsh-mindmap` 和描述，不是 npm 包名，所以加 scope
不会影响 `dsh-mindmap` 的搜索曝光。

---

## 1. 当前状态

| 市场要求 | 状态 |
|---|---|
| `package.json` 声明 `dsh.bundle.patch` | ✅ |
| 仓库根有 `cordis.patch.yml`，且有一行 `insert` | ✅ |
| `dsh.client.platform = "web"` | ✅ |
| 真实可运行代码 | ✅ |
| 官方 `@deepseek-ai/*` 放在 `peerDependencies`，含预发布分支 | ✅ |
| `screenshots.json` / `LICENSE` | ✅ |
| npm 包名唯一 | ✅ `@zhengxiantai/dsh-mindmap` |
| `repository` 指回 GitHub | ✅ |
| GitHub 仓库已有第一个 commit | ✅ `f4a39e4` 起 |
| GitHub 仓库加 `dsh-plugin` topic | ✅ 已通过 API 设置 |
| GitHub 仓库创建满 1 天 | ✅（2026-11-23 创建） |
| npm 登录 | ✅ `zhengxiantai`（2026-12-07 重新通过网页登录） |
| npm 发布 | ✅ `0.9.0`（2026-11-27）、`0.11.0`、`0.11.1`（2026-11-28）、`0.11.2`、`0.11.3`（2026-12-01）、`0.11.4`（2026-12-07）、`0.12.0`、`0.12.1`（2026-12-14）、`0.12.2`（2026-12-16）、`0.12.3`（2026-12-17）、`0.12.6`（2026-12-17，latest）已发布 |
| 市场目录 PR | ✅ [#18800](https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/pull/18800)（仅 1 个文件） |

### 0.9.0 修复回顾（已发布）
0.8.0 在别的电脑上「装了但没反应」：npm 包名是 scoped 的 `@zhengxiantai/dsh-mindmap`，而 `lib/client.js` 把工厂 id 写成了未 scoped 的 `dsh-mindmap`。DSH 的 client-modules 按**包名**索引启动图，id 不一致就抛
`client-modules: no registered factory for "@zhengxiantai/dsh-mindmap"`，Host 半侧加载、Client 半侧不出现。本机用 `install.ps1` 把包名改成 `dsh-mindmap`，恰好掩盖了这个 bug。

### 0.11.1 已发布（2026-11-28）

profile 里的 `"@zhengxiantai/dsh-mindmap": "^0.11.0"` 现在会解析到 `0.11.1`。`install.ps1 -Force` 只复制 `lib/` 等文件、不改依赖声明；下一次 pnpm/插件安装会从 registry 拉取 0.11.1，内容与本地发布副本一致，只有未发布的本地改动会被覆盖。要让本机持续跟随 registry：

```powershell
pnpm add "@zhengxiantai/dsh-mindmap@^0.11.1" --dir C:\Users\tai01\.dsh\profiles\desktop
```

修复后 npm 包名、`node_modules` 目录名、挂载行名与工厂 id 四者统一为 `@zhengxiantai/dsh-mindmap`。发布前先跑：

```powershell
node ..\test\client.test.mjs   # 断言工厂 id === package.json name
```

### 0.11.2 已发布（2026-12-01）

- 总结调用在 configure 阶段选择模型最低推理强度（官方 DeepSeek 路由为 `off`），并把默认输出上限从 700 提高到 1200，避免长会话的思考 token 在 JSON 输出前耗尽上限；
- 完整 JSON 即使 finish reason 是 `max-tokens` 也接受；被截断或只有思考内容时才标记 degraded；
- degraded 记录不再复用：Host 端绕过缓存重试，Client 端每次打开地图会重试一次；
- 失败时不再用首条用户消息充当概要（fork 会继承根话题输入，导致所有节点相同）；卡片没有概要时只显示标题；
- 摘要记录带 `title`/`titleSource`；DSH `fallback` 或较早的自动标题（`provider`）由模型 `topic` 替换并标 `AI 标题`，用户手动改过的标题始终优先；
- 缓存版本升到 2，旧的 v1 假概要会被丢弃并重新生成；
- 详情「带回结论到…」打开话题选择框：当前地图所有话题都是鼠标可点的目标行，父话题固定在最上面并标记；点击后只把结论预填到目标话题输入框，不自动发送。

发布记录：

- 发布方式：`npm stage publish --access public` + `npm stage approve <stage-id>`（浏览器/OTP 2FA）；
- stage id：`271f9454-2cf4-411d-ac89-191823cbc8b6`；
- `dist.shasum`：`f571056f909feec4641077f000cfb28575c28f3b`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.11.2` / `latest`。

本机 profile 要跟随 registry：

```powershell
pnpm add "@zhengxiantai/dsh-mindmap@^0.11.2" --dir C:\Users\tai01\.dsh\profiles\desktop
```

### 0.11.3 已发布（2026-12-01，安全修复）

- `/mindmap/api/*` 不再只依赖 Host/Origin 字符串检查：`/health` 在 fence 内返回进程级随机 token，其余接口要求 `x-mindmap-token` 或 `ctx.connection.admit()` 认可的有效浏览器/API Peer；
- `Origin` 比较改为完整 authority（host:port），并拒绝 `Sec-Fetch-Site: cross-site`，包括 opaque `Origin: null` 的跨站请求；
- token 只出现在同源 health JSON 中（`cache-control: no-store`、`x-content-type-options: nosniff`，不写 URL），跨站页面无法读取；
- Client 启动时先取 token，401/403 时刷新 token 重试一次；
- 版本号、`health.version` 和 npm 包同步到 `0.11.3`。

发布记录：

- 发布方式：`npm stage publish --access public` + `npm stage approve <stage-id>`（Windows Terminal 内输入 OTP）；
- stage id：`be7bf750-09cc-498a-8a9b-4826b269835f`；
- `dist.shasum`：`9e76533e4eccc4ad9301658eb39c94f71c07aebc`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.11.3` / `latest`。

```powershell
pnpm add "@zhengxiantai/dsh-mindmap@^0.11.3" --dir C:\Users\tai01\.dsh\profiles\desktop
```

### 0.11.4 已发布（2026-12-07，标题冻结并写回侧栏）

- Host 在节点第一次成功总结时把模型 `topic` 冻结为 `autoTitle`；后续摘要只更新 `summary` / `open`，`topic` 与 `autoTitle` 不再变化；
- 标题只取该分支**自己拥有的第一个完整轮次**：用 `readSurface().inheritedEventCount` 跳过 fork 继承前缀，避免所有子节点用根话题命名；
- 提示词增加 `firstExchange`（首次总结）或 `lockedTitle`（后续总结），要求模型只基于首个自有轮次命名，后续复制固定标题；
- 旧 v2 缓存加载时把已有 `topic` 迁移为 `autoTitle`，避免升级后再次批量改名；
- Client 首次拿到 `autoTitle` 且当前标题仍是 `fallback` / `provider`、摘要标题与当前标题一致时，调用 `Session.rename()` 写回 `session/title`；写回后左侧栏、地图和浮窗同步，用户改名优先；
- 每个会话每个页面生命周期最多自动写一次标题，失败只记录 warning，不覆盖用户标题；
- 版本号、`health.version` 和 npm 包同步到 `0.11.4`。

发布记录：

- 发布方式：`npm stage publish --access public` + npmjs.com 账户设置 → **Staged Packages** → Approve（网页 2FA）；CLI 的 `npm stage approve` 对网页授权 token 会报 400，需使用网页批准或数字 OTP；
- stage id：`afd17b20-2bbf-42ab-9092-7109b54b6f94`；
- `dist.shasum`：`abd6eb3e82b72ae13c140d73f56cf0aaef5fa6a7`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.11.4` / `latest`。

### 0.12.0 已发布（2026-12-14，DSH 0.3 兼容与地图交互）

- 适配 DSH `0.3.0-rc.2`：`engines.dsh` 改为 `^0.3.0-rc.2`，客户端使用 React 19 共享模块表；
- 修复会话草稿 `draftSnapshot` 语义对象读取、`conversation.content` factory 根元素/`onWorkspaceSelected`、`/mindmap/api/turns` 的 token 鉴权、Host `ProjectionSnapshot.values`、列表摘要外补拉 `sessionStats`、侧栏嵌套工作区包装等问题；
- 地图交互：按住左键拖动平移且不选中节点文本；右键或触摸板双指点击以约 300ms 动画适配视图；适配后单击节点居中并恢复 100% 尺寸；滚轮/按键缩放后单击节点只居中不改尺寸；`+`/`-` 以当前鼠标位置为中心步进缩放；
- 版本号、`health.version` 和 npm 包同步到 `0.12.0`。

发布记录：

- 发布方式：`npm stage publish --access public` + 浏览器 2FA 授权后 `npm stage approve <stage-id>`；
- stage id：`271ade4a-0e98-4a1c-9d16-f1939f2b91ff`；
- `dist.shasum`：`b63d2924402bcd089382b12edc898c14b9100be0`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.12.0` / `latest`。

### 0.12.1 已发布（2026-12-14，dshmarket 简介与大型工程示例图）

- 新增 `docs/preview-large-project.png` 并在 `screenshots.json` 中作为首图，用于 dshmarket 与 README 展示；
- `package.json` / README 简介改为突出「大型工程按分支隔离上下文，避免上下文爆炸」、思维导图功能与快捷操作；
- 更新 `marketplace/data/plugins/ZhengXianTai__dsh-mindmap.yml` 并提交 awesome-dsh-plugin PR #23071 更新市场简介（待合并）：中文 98 字；仓库 `screenshots.json` 会被市场截图探针自动读取；
- 无运行时代码变化；版本号、`health.version` 和 npm 包同步到 `0.12.1`。

发布记录：

- 发布方式：`npm stage publish --access public` + 浏览器 2FA 授权后 `npm stage approve <stage-id>`；
- stage id：`0aa1006c-fbcb-4684-8480-5c106ad5a728`；
- `dist.shasum`：`6243676fa8626f0c74b6f30e4efe8c9a5ff7e736`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.12.1` / `latest`。

### 0.12.2 已发布（2026-12-16，显式声明 DSH 版本范围）

- 将 `engines.dsh` 从 `^0.3.0-rc.2` 改为显式范围 `>=0.3.0-rc.2 <0.4.0-0`，确保当前 DSH `0.3.0-rc.2` / `0.3.0-rc.3` 以及同版本线的预发布和正式版本明确匹配，避免 dshmarket 兼容筛选隐藏插件；
- `engines.node` 放宽为 `>=24.9`（插件代码不依赖 24.22.3 专有 API；DSH 0.3 的 Node 要求由宿主自身校验）；
- 无运行时代码变化；版本号、`health.version` 和 npm 包同步到 `0.12.2`。

发布记录：

- 发布方式：`npm stage publish --access public` + 浏览器 2FA 授权后 `npm stage approve <stage-id>`；
- stage id：`54c6527e-7aaf-47e8-b7e5-001b88e4c5c1`；
- `dist.shasum`：`2e904803333673962a179110f8f2cd1b8ee6cc90`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.12.2` / `latest`。

### 0.12.3 已发布（2026-12-17，大树性能优化）

- `layoutTree` 预计算每个节点的完整后代数，消除 `NodeCard` 每次渲染递归统计子树的 O(N²) 开销；
- `NodeCard` / `MapEdges` 使用字段级 `React.memo` 比较并保持节点操作回调稳定，打开删除确认框、拖拽缩放、后台摘要/投影更新时不再重渲染整棵地图；
- 左侧栏树装饰器改用带间隔的 `order` 局部赋值、缓存已排序行与缩进，并把 `MutationObserver` 收敛到结构变化；删除/新增节点不再全量写侧栏样式；
- 摘要缓存按增量 id 请求并跳过无变化的合并，投影请求按可见树 id 去重，自动标题写回避免每个列表快照上的无意义异步空转；
- 无 Host 协议变化；版本号、`health.version` 和 npm 包同步到 `0.12.3`。

发布记录：

- 发布方式：`npm stage publish --access public` + 浏览器 2FA 授权后 `npm stage approve <stage-id>`；
- stage id：`8360fd1c-e7a4-494a-a6ab-8daee29243bb`；
- `dist.shasum`：`681e8adc6d9daf386a0763a77d9dfc426a5f35ce`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.12.3` / `latest`。

### 0.12.6 已发布（2026-12-17，子话题浮窗与地图修复）

`0.12.4`、`0.12.5` 是本地迭代版本，没有单独发布到 npm；以下修复合并进入 `0.12.6`：

- DSH 0.3 的 `conversation` 绑定只有在 Session 引用持有 `conversation` retain facet 时才跟随事件流。浮窗此前 `retain` 没有传 `facets: { conversation: true }`，所以新子会话的消息只写进会话日志，浮窗不刷新，点击侧栏重新打开后才显示。现在浮窗和 `openSession` 兜底都持有 conversation facet；
- 浮窗直接订阅绑定 Session 的快照，以首条消息的 `promptAttempted/running` 触发 settle，不再等待可能缺失或滞后的客户端列表行；settle 也不再要求浮窗处于打开状态，刷新后已有自己的消息的子会话会自动转为正式节点；
- fork 后先 `refreshProjections(childId)` / `refresh()`，让继承历史的子会话立即被视为非空白；父节点没有已完成轮次时改为 fork 到最后一个已观察事件，只有完全无事件时才用 `atSeq: 0` 轻量种子；
- 浮窗打开 seeded child 时通过 Session API 自动预载最多 3 页继承历史；地图当前节点优先读取 DSH 持久化的 `dsh.sessions.current`，避免切换瞬间 `retainedBy.mainView` 指向旧会话；选中的草稿子话题也会显示在地图上；
- 子话题 fork 使用 DSH `increaseTitle` 生成可区分的草稿标题，首条消息后仍按问题重命名；标题递增失败但子会话已创建时保留该子会话，避免产生重复孤儿；
- Host 协议无变化；版本号、`health.version` 和 npm 包同步到 `0.12.6`。

发布记录：

- 发布方式：`npm stage publish --access public`，等待 npm 自动检查从 `validating` 变为 `staged` 后，在 npmjs.com 的 Staged Packages 页面完成 2FA 批准；
- stage id：`f9dba29c-a4d8-4d6c-bfa7-35bd099b0de1`；
- `dist.shasum`：`27d493577577d7c50f97a0856ab9d6ba818f909f`；
- `npm view @zhengxiantai/dsh-mindmap version dist-tags` 已确认 `0.12.6` / `latest`。

`peerDependencies` 使用显式预发布分支，例如：

```json
">=0.2.0-rc.1 <0.3.0-0 || >=0.2.1-rc.1 <0.3.0-0 || >=0.2.2-rc.1 <0.3.0-0 || >=0.2.3-rc.1 <0.3.0-0"
```

这样 `0.2.1-rc.3` 不会被 node-semver 静默排除。

---

## 2. 发布 npm 包

项目根已有 `.npmrc`：

```ini
registry=https://registry.npmjs.org/
```

`package.json` 里也有：

```json
"publishConfig": {
  "access": "public",
  "registry": "https://registry.npmjs.org/"
}
```

确认登录和包内容：

```powershell
cd D:\Projects\DSH-TREE\dsh-mindmap
npm whoami
npm pack --dry-run
```

`npm pack --dry-run` 应该只包含 `lib/`、`cordis.patch.yml`、README、
LICENSE、PUBLISHING、screenshots、docs 和 package.json；不能有
`node_modules/`、`test-output/` 或 `.tgz`。

发布：

```powershell
npm publish --access public
```

发布后验证：

```powershell
npm view @zhengxiantai/dsh-mindmap version repository
```

npm 11 对新包返回 `202 Accepted`，会提示 “being processed and may take a few minutes”；通常 1–3 分钟后 `npm view` 才能查到，未立即出现不是失败。

如果 npm 提示 OTP，输入验证器里的 6 位码即可。**recovery code 只有在
验证器丢失时才使用，用一次就作废，不要提交到仓库。**

### 2FA 与 staged 发布（npm 11）

账号开启 `auth-and-writes` 时，直接 `npm publish` 必须输入 OTP。没有交互终端（例如由 agent 执行）可以先把版本 stage，把 2FA 推迟到 approve：

```powershell
npm stage publish --access public   # 不需要 OTP
npm stage list                      # 查看 stage id / 状态
npm stage approve <stage-id>        # 在交互终端输入 OTP，公开并更新 latest
npm stage reject <stage-id>         # 放弃这次 stage
```

staged 版本在批准前不会出现在 `npm view <包>@<版本>` 里；批准后 `dist-tag` 才会更新。

### 更新版本

```powershell
npm version patch
npm publish --access public
```

npm 路线不需要再改目录 YAML；市场会按仓库的 `repository` 字段自动映射到
新版本。

### 不发 npm 的备选

如果以后改成 GitHub Release tarball，把 `.tgz` 挂到 Release，并在目录
条目里加 `tarball:`。推荐钉 tag：

```yaml
tarball: https://github.com/ZhengXianTai/dsh-mindmap/releases/download/v0.7.0/dsh-mindmap-0.7.0.tgz
```

不要写 `latest/download/dsh-mindmap-0.7.0.tgz`，下次发版会 404。

---

## 3. GitHub 仓库设置

仓库已经创建并推送了第一个 commit，不再需要新建仓库。

### 添加 Topics

在仓库首页右侧 **About** 区域点齿轮/铅笔（Edit repository details），在
**Topics** 里添加并保存：

```text
dsh-plugin
deepseek-harness
dsh
mindmap
mind-map
session-tree
subtopic
floating-window
javascript
```

`dsh-plugin` 是市场收录的硬性要求。

### 仓库年龄

仓库创建于 **2026-11-23 22:09（本地时间）**；市场 CI 要求创建满 1 天，
所以最早 **2026-11-24 22:09 之后**再提目录 PR。

### 推送

仓库本地已配置 `http.version = HTTP/1.1`，GitHub 网络不稳时优先用它：

```powershell
git -c http.version=HTTP/1.1 push
```

---

## 4. 提目录 PR

Fork 并 clone：

```powershell
git clone https://github.com/<your-github>/awesome-dsh-plugin.git
cd awesome-dsh-plugin
git checkout -b add-zhengxiantai-dsh-mindmap
```

新建**一个**文件：

```text
data/plugins/ZhengXianTai__dsh-mindmap.yml
```

内容：

```yaml
url: https://github.com/ZhengXianTai/dsh-mindmap
name: ZhengXianTai/dsh-mindmap
category: ui
description:
  en: 'A map-first DeepSeek Harness (DSH) plugin: the session tree is the main mind map, and a frosted floating chat forks a child subtopic when you send its first message.'
  zh: 'DeepSeek Harness（DSH）插件：会话树就是主面板思维导图；在毛玻璃浮窗里发送第一条消息，会生成子话题节点。'
# icon: https://raw.githubusercontent.com/ZhengXianTai/dsh-mindmap/main/docs/icon-180.png
```

然后：

```powershell
git add data/plugins/ZhengXianTai__dsh-mindmap.yml
git commit -m "Add ZhengXianTai/dsh-mindmap"
git push origin add-zhengxiantai-dsh-mindmap
```

去 <https://github.com/awesome-dsh-plugin/awesome-dsh-plugin> 开 PR：

- 只改这一个文件，不要手改生成的 README，不要动别人的条目；
- PR 正文说明它和已有 `dsh-session-mindmap` 的区别：本插件是**实时会话树
  + 主面板 + 浮窗输入即 fork 子话题**，不是静态 HTML 导出；
- 不要向 `dsh-market/dsh-market` 提条目。

CI 会检查：条目数 ≤ 3、目标仓库有 `dsh.bundle`、仓库满 1 天、
`awesome-lint`/站点构建。失败会在 PR 里指出，同一分支推修复即可。

---

## 5. 合并之后

目录合并后，市场下一次拉取 `plugins.json`（通常一天内）就能搜到：

1. **Settings → Plugin Market**（DSH 0.2.1 起 Settings 在账号菜单里）；
2. 搜 `dsh-mindmap` / `ZhengXianTai`；
3. 一键安装，刷新页面。

等价命令：

```powershell
dsh plugin --profile web add @zhengxiantai/dsh-mindmap
```

---

## 6. 提交前检查清单

```text
[ ] package.json name = @zhengxiantai/dsh-mindmap
[ ] lib/client.js 的 __ModuleLoader__ id === package.json name（scoped！）
[ ] cordis.patch.yml insert.name = @zhengxiantai/dsh-mindmap
[ ] install.ps1 把包复制到 node_modules/@zhengxiantai/dsh-mindmap，不改名
[ ] package.json repository 指回 GitHub
[ ] npm whoami = zhengxiantai
[ ] npm pack --dry-run 没有 node_modules / test-output
[ ] npm publish 成功，npm view 能查到 version
[ ] GitHub 仓库 public + dsh-plugin topic + 创建满 1 天
[ ] 描述只写实际做到的功能，不夸大
[ ] 只新增 data/plugins/ZhengXianTai__dsh-mindmap.yml 一个文件
[ ] 不向 dsh-market 仓库提条目
```

发布后建议在另一台干净电脑上验一遍：装完刷新页面，侧边栏应出现「话题地图」；如果整页停在「Failed to load plugins」，先看控制台是不是又出现 `no registered factory`（说明客户端 bundle 和包名又不同步了）。

## 参考

- 目录仓库：<https://github.com/awesome-dsh-plugin/awesome-dsh-plugin>
- 贡献指南：<https://github.com/awesome-dsh-plugin/awesome-dsh-plugin/blob/main/contributing.md>
- 市场前端：<https://github.com/dsh-market/dsh-market>
- 目录线上数据：<https://awesome-dsh-plugin.com/plugins.json>
- npm 包：<https://www.npmjs.com/package/@zhengxiantai/dsh-mindmap>
