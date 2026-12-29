# dsh-mindmap

把 DSH 的主面板变成一张**思维导图**，并把会话装进一个可拖拽、可缩放的**悬浮窗**：

- **地图主区**：左栏选择任意话题，主面板不会切回会话，而是载入该话题的树并聚焦节点；
- **浮窗即子话题**：节点获得焦点后按 `Ctrl+Shift+M` 或点按钮，浮窗打开一个继承当前上下文的子话题草稿；在浮窗里直接输入并发送，思维导图**当场长出子节点**，浮窗随后切换到该子话题继续对话；
- **左侧栏会话树**：工作区里的会话按 fork 父子层级缩进排列（只缩进、不画线）；父节点在前、子节点逐级缩进，空白的「新会话」占位行不再抢在最前面；
- **大尺寸毛玻璃**：默认四周留 28px，占据地图内容区约 95%，半透明 + 背景模糊，能隐约看到下面的地图；八方向拖动边框/角可改大小，尺寸会记住，直到你再次调整；`⛶` 可一键最大化铺满地图面板，`❐` 还原到之前的尺寸；
- **节点清理**：地图卡片右上角 `🗑` 或浮窗标题栏 `🗑` 删除节点（DSH 的归档语义），确认后从侧栏和地图移除；会话日志保留，可在归档中恢复；子话题保留并接到最近的可见父节点下；
- **导出图片**：顶部工具栏「导出图片」把当前根话题的完整话题树导出为高清 PNG（默认 2 倍分辨率，包含折叠起来的分支），自动下载；卡片、连线、标题/概要、AI 标题与当前节点徽标、轮次/时间信息都会保留；
- **轮次回退**：浮窗 `☰` 列出节点内的每一轮；选一轮「从此轮重开」，会创建一个只保留该轮之前历史的新节点，该轮及之后被切掉，旧节点归档；
- **浮窗状态保持**：浮窗打开后会一直保持打开，回合完成、页面刷新或地图重新挂载都不会把它关掉；只有 `×` 或 `Ctrl+Shift+M` / 顶部「浮窗」按钮会切换状态。例外：切换思维导图（左侧栏选中另一个话题，或顶部根话题下拉）时会关闭浮窗，避免旧对话遮住新地图；
- **轮次导航层级色**：浮窗右侧官方的「轮次导航」按层级固定着色——当前节点蓝、父节点绿、祖父节点琥珀、更高层紫/粉/灰；只给导航条着色，消息正文不变，也不加图例；
- **标题同步重命名**：节点 `✎`、详情「重命名」、浮窗 `✎` 都能弹出重命名窗口；写回 DSH 的 session title 后，左侧栏、地图卡片和浮窗标题同步。反过来，在左侧栏重命名也会立即反映到地图；用户标题始终优先，节点的首个自动标题会写回左侧栏，后续摘要不再改它；
- **结论可带回任意话题**：当前话题有摘要时，详情里的「↩ 带回结论到…」打开当前地图的话题选择框，用鼠标点任意目标（父话题置顶并标记）；结论只预填到目标输入框，不自动发送；
- **大型工程上下文隔离**：子话题从父会话的精确前缀 fork，只携带父级上下文；不同分支之间互不污染，回到父话题时父会话也不会带上子话题的上下文——大型工程可以拆成多条支线分别推进，避免上下文爆炸。

![大型工程话题树示例](docs/preview-large-project.png)

> 示例：大型工程按分支拆解话题；每条分支独立继承上下文，分支之间互不污染，避免上下文爆炸。

![地图主区与浮窗](docs/preview-float.png)

> 真实 DSH 会话：地图占主区，大尺寸浮窗里是官方 `conversation.content`（消息、输入框、`+` 添加文件、完全权限、DeepSeek-V4.1-Flash / 1017 / Max）。

> 想上架 DSH 插件市场？见 [PUBLISHING.md](PUBLISHING.md)。仓库和市场展示名保留 `dsh-mindmap`，npm 包使用 scoped 名 `@zhengxiantai/dsh-mindmap`。

![话题树](docs/preview.png)

> 同一张图的分叉效果：从“DSH 树状会话思维导图插件”生长出“测试：上下文隔离是怎么做到的？”子话题。

---

## 地图主区与会话浮窗

DSH 的 `main` 是 keyed slot，一次只渲染一个面板。本插件把地图注册为 `main` 的**默认 `conversation` cell**（比官方会话面板更低优先级，覆盖它），因此 `layout.panelInfo.activePanelId` 始终是 `null`——DSH 的原生右侧栏（`dsh-better-sidebar` 的宿主）会继续挂载在地图右侧。地图本身仍占据主区域，并做三件事：

1. **地图优先**：包装 `uiWorkspace.openSession`。当地图模式开启时，左栏点击会话只会 retain/select 该会话并把主面板保持在默认 cell，地图随后 root 到该话题、聚焦节点；右侧栏、文档标题、完成提醒仍跟随选中会话。
2. **浮窗即子话题**：`Ctrl+Shift+M` / 底部 CTA / 节点 `+` 在当前节点下 fork 一个子会话，浮窗直接绑定它；子会话在收到第一条新消息前是**草稿**，地图不显示；发送后地图出现子节点，浮窗切到普通对话，后续消息继续这个子话题。关闭草稿（×）会归档未用的 fork；最小化/隐藏则保留。
3. **查看已有对话**：双击节点、节点 `◱`、详情「查看对话」打开普通浮窗，输入继续当前话题，不再创建子节点。
4. **地图交互**：鼠标左键按住拖动平移地图（从节点卡片上开始也可以），拖动过程中不会选中节点文字；右键或触摸板双指点击会以约 300ms 的动画适配整个视图；适配后单击节点会把该节点居中，并把视图恢复到默认尺寸（100%）；如果已经用滚轮/触摸板缩放或 `+`/`-` 按键缩放过，再单击节点只会居中、不改变当前缩放比例；`+`/`-` 每次按键按一步以当前鼠标位置为中心缩放。

浮窗渲染官方 `conversation.content` factory：

   ```jsx
   <SessionProvider session={reference}>
     {renderFactorySlot('conversation.content', {
       variant: 'embedded', phase: 'active', hero: false,
       onWorkspaceSelected: (workspaceId, beforeOpen) => openWorkspace(workspaceId, beforeOpen),
     })}
   </SessionProvider>
   ```

这个 factory 包含消息视图、输入框、`conversation.input.attachments`（添加文件）、`conversation.input.permission`（权限预设）、`conversation.input.model`（模型/推理强度）以及工具卡、审批、停止按钮等，都是官方组件。

浮窗自绘标题栏、拖拽、缩放、最大化/还原、最小化、几何记忆、隐藏/恢复、`🗑` 删除节点和「在主页打开」；没有使用官方 `main.conversation` 的 header（标题/面包屑/视图 tab/会话菜单），这部分自绘精简版。

`🗑` 调用 `uiWorkspace.archiveSession(id, { stopActivity: true })`：从侧栏和地图移除，运行中的工作先停止；这是 DSH 的**归档**语义，不是永久删除，日志仍在，可在归档里恢复。地图通过订阅 `uiWorkspace.workspaces.list` 的 `archivedSessionIds` 过滤归档会话。

地图卡片右上角的 `🗑` 与浮窗标题栏的 `🗑` 使用**同一个确认框、同一个归档调用**：删除只影响这一个节点，子话题不会被级联删除；归档过滤后 `buildForest` 会把它们提升到最近的可见祖先下，所以树不会断。删除当前浮窗绑定的节点会同时关闭浮窗；删除正在选中的节点会清掉选中态。

### 轮次回退（不是原地删消息）

浮窗标题栏的 `☰` 打开轮次列表。Host 半侧通过 `ctx.sessionQuery.observeSession(id)` 读取**完整原始事件**，按 `user/message` 切出每一轮，返回 `startSeq / endSeq / preview / time`。

选「从此轮重开」时：

- 用 `ctx.sessions.fork({ sessionId, atSeq: startSeq - 1 })` 创建一个新节点（`atSeq` 是**包含式**边界，所以用 `startSeq - 1` 保留该轮之前的事件）；
- 新节点继承该轮之前的历史；
- 这一轮及之后的轮次不会进入新节点；
- 旧节点归档（可恢复），地图上由新节点接替它的位置；如果旧节点有子话题，子话题会提升到最近的可见祖先下；
- 新节点标题会尝试改为「旧标题 · 回退」。

这个功能是 **A：轮次级回退**，效果是“删掉这一轮及之后”，不是从中间抽掉一轮后保留后面的轮次。后者需要重写 append-only 日志，未实现。

### 轮次导航层级色

浮窗右侧、贴着滚动条的官方「轮次导航」（`nav[aria-label="轮次导航"]`，每轮一根可点击短横条）会按**相对当前节点的层级**固定着色：

| 层级 | 含义 | 颜色 |
|---|---|---|
| 0 | 当前节点自己的轮次 | 蓝 `#3b82f6` |
| 1 | 从父节点继承的轮次 | 绿 `#10b981` |
| 2 | 从祖父节点继承的轮次 | 琥珀 `#f59e0b` |
| 3 | 曾祖父节点 | 紫 `#8b5cf6` |
| 4 | 更高层 | 粉 `#ec4899` |
| 5+ | 更深祖先 | 灰 `#64748b` |

![轮次导航层级色](docs/turn-rail-colors.png)

判定方法：

- Host 的 `/mindmap/api/turns` 在原始事件里找 `session/end-seed` 且 `data.inherited === true` 的事件，这些是 fork 时复制前缀的边界；
- 结合 `turnOutline` projection 的每个 `turn/start.seq`，一个轮次的 `level = 边界中 >= 该轮 startSeq 的个数`；
- 当前节点自己的轮次没有边界压在上面，level 0；父节点前缀跨过 1 个边界，level 1；祖父跨 2 个，以此类推；
- Client 只监听 `.mm-float` 内的 `nav button[data-index]`，把 `--dsw-alias-border-l4` 和 `--dsw-alias-label-primary` 改成对应层级色，因此只影响导航条的 `::before`，不改消息、不改全屏对话；
- 颜色是常量数组，不会随机生成；没有图例/徽标（按当前需求保持简洁）。

### 左侧栏会话树

官方侧栏的每个工作区把会话平铺成一行行标题。插件在客户端加了一层**只影响渲染**的装饰，不改标题、不改 Host 数据、不改会话顺序：

- 从 `ctx.sessions.list` 的 `parentId` 构建当前可见行的父子关系；父行在前、子行缩进 `12px`，深度按父链累加；**只缩进，不画树线**；
- 插件自己 fork 出新话题时会把 `childId → parentId` 记在本地（`dsh-mindmap.forkParents.v1`）。DSH 当前的普通 `fork()` 不写 `parentSession`，会话快照因此没有父链；这个本地记录同时供侧栏缩进、地图层级、详情「回到父话题」和轮次回退使用，**地图与侧栏看到的是同一棵树**；
- 重排用 CSS `order`（DOM 身份、点击、悬停、拖拽事件都不变），缩进用行内 `padding-inline-start`；
- DSH 默认把空白的「新会话」占位行放在最前面；这里按“不置顶”处理，把它排到同一工作区的根层末尾；
- 只处理官方侧栏 `groupSection` 内的会话行；搜索/平铺视图和其他侧栏插件的行不动；
- 父行被折叠、归档或被“显示更少”过滤掉时，子行接到最近的可见祖先；没有父链的会话保持根层平铺。

### 浮窗状态保持

浮窗的 `open / sessionId / mode / parentId / brief / maximized` 会写进 localStorage（`dsh-mindmap.floatState.v1`）。回合完成只更新会话数据，不会改 `float.open`；同时：

- `showChat` 打开失败时不再关闭已有浮窗；
- 子话题草稿 settle 成正式节点时只切 `mode`，不重新打开/关闭浮窗；
- 地图是默认 `conversation` cell 的占位者，自动面板切换不会卸载它；浮窗因此不会因为面板切换消失；
- 页面刷新或地图重新挂载后，会从 localStorage 恢复原来的浮窗状态；隐藏的浮窗保持隐藏，直到用户再次切换；
- 例外：切换思维导图时（从左侧栏选择另一个话题，或顶部根话题下拉）会关闭属于上一个话题的浮窗；如果左侧栏点的就是浮窗当前话题则保持。之后按 `Ctrl+Shift+M` / 顶部「浮窗」会打开新选中节点的对话。

### 几何与拖拽缩放

- 默认几何：`x = 28`、`y = 地图 header 高度 + 28`、`w = 面板宽 - 56`、`h = 面板高 - header - 56`，即左右下各留 28px，顶部在地图工具栏下方留 28px；
- 八方向缩放手柄：上/下/左/右 + 四角，最小 `400 × 280`；
- 拖标题栏移动、拖任意边/角改大小；`pointerup` 时把 `x/y/w/h` 写入 `dsh-mindmap.float.v2`，下次打开、刷新或重启后沿用，直到用户再次调整；
- `⛶` 最大化时铺满整个地图面板（含地图 header），隐藏八向缩放手柄并禁用拖动；`❐` 还原到最大化前的 `x/y/w/h`，保存的几何不变；
- 如果窗口被缩小、保存的尺寸超出当前面板，会临时 clamp 到可视范围，但不会覆盖原记录。

**右侧栏可以留在地图旁边。** DSH 的原生右侧栏只在 `activePanelId === null` 时挂载；地图占用默认 `conversation` cell，因此 `dsh-better-sidebar` 的文件/变更/任务 tabs 仍然显示在右侧，底部工作台属于 `shell.bottom`，也保持停靠。地图工具栏新增「右侧栏」按钮（调用 `ctx.sidebarRight.toggleExpanded()`），地图模式下也能开合右栏；浮窗只占地图区域，不覆盖右栏。

浮窗依赖 `conversation.content` 这个**内部 factory 契约**（机制是公开的 Component Factory，具体名字/入参不是文档承诺），以及 `conversation.input` 的 draft 读取用于子话题命名。插件做了运行时探测和 `FloatBoundary` 回退：版本不兼容时显示「在主页打开」，不会影响地图。

### 导出图片

地图工具栏的「导出图片」把**当前根话题的整棵树**画成一张 PNG 并触发浏览器下载，不依赖其他插件或截图服务：

- **完整内容**：导出使用 `layoutTree(rootTree, new Set())` 重新排布，所以当前被折叠的分支也会出现在图片里；顶部根话题下拉选中的是哪棵树，就导出哪棵树；
- **干净的图片**：不画工具栏、详情抽屉、浮窗或节点操作按钮；保留节点位置、贝塞尔连线、卡片圆角/边框/阴影、标题/两行概要/轮次/时间、AI 标题/当前节点/子节点数徽标以及进行中/总结中状态；
- **跟随主题**：从真实地图 DOM 读取 `--mm-*` 主题色，并沿祖先合成不透明背景；亮色、暗色主题导出各自的配色，不会得到透明底；
- **清晰度与上限**：默认 2 倍像素密度；为避免超出浏览器 Canvas 上限，最大边限制为 `16384px`、总像素限制为 `64,000,000`，超大树按比例缩小；
- **文件名**：`<根话题标题>-YYYYMMDD-HHmm.png`，非法路径字符替换为 `-`，Windows 保留设备名加前缀；
- **文本排版**：项目不使用构建步骤或第三方 canvas 库，标题单行省略、概要最多两行截断，中文按字换行、英文按词换行；
- **状态与失败**：导出期间按钮禁用并显示「导出中…」，成功后 Toast 提示「图片已导出」；失败会提示「导出图片失败」并写入浏览器控制台日志。

![导出图片示例](docs/preview-export.png)

---

## 为什么“回到主话题不会上下文爆炸”

这不是插件在提示词里做了裁剪，而是 DSH 会话模型本身的性质，插件只是把它变得好用：

- 每个会话是一份 append-only 的事件日志，模型历史由日志派生；
- fork 会从源日志的**精确前缀**复制出子会话，之后两个会话各写各的日志；
- 所以子话题里发生的任何事都不会写进父会话，父会话回到主线时上下文与分叉前完全一致。

插件提供两种分叉方式，对应两种“上下文预算”：

| 模式 | 做法 | 适合 |
|---|---|---|
| **继承当前上下文** | `ctx.sessions.fork({ sessionId })`，默认切在最后一个**完整轮次**的边界 | 顺着当前思路深入，子话题需要完整背景 |
| **轻量子话题** | `ctx.sessions.fork({ sessionId, atSeq: 0 })`，只保留源会话的种子事件；不自动带父摘要，直接在浮窗里写新问题 | 跳出去查一个独立概念，希望子话题上下文尽量小 |

回到父话题时，还有一个可选的“**带回结论**”：把当前话题的自动摘要作为草稿追加到任意指定话题的输入框（只预填，不自动发送）。点详情里的「↩ 带回结论到…」会弹出当前地图的话题列表，用鼠标点目标行即可；父话题会排在最前并标记「父话题」，也可以选择兄弟、子话题或根话题。这样目标主线知道结论，但没有源话题的过程。

---

## 它是怎么挂进 DSH 的

DSH 的插件是 Cordis 插件，一个包可以同时有 **Host 半侧**（Node，`lib/index.js`）和 **Client 半侧**（浏览器 bundle，`lib/client.js`）。`package.json` 的 `dsh` 字段声明 bundle patch 与浏览器入口，Loader 把它作为一行挂进 profile 的插件树。

```text
package.json
  dsh.bundle.patch -> cordis.patch.yml   # 一行 insert: { id: mindmap, name: @zhengxiantai/dsh-mindmap }
  dsh.client       -> platform: web      # 扫描出 lib/client.js，注入 window.__DSH_BOOT__
  exports["./client"]
```

**硬性约定（0.9.0 起）**：`lib/client.js` 的 `window.__ModuleLoader__.load({ id })` 必须等于 `package.json` 的 `name`。client-modules 用包名索引启动图，id 不一致时页面会抛 `no registered factory for "<包名>"`，Host 半侧照常工作、Client 半侧完全不出现——这正是 0.8.0 从市场装到别的电脑后“装了但没反应”的原因（当时本地挂载把包名改成了 `dsh-mindmap`，把问题盖住了）。`test/client.test.mjs` 现在会直接比对这两个值。

### 兼容性

| 项 | 值 |
|---|---|
| 已验证 DSH | `0.3.0-rc.2`（Web profile 真实浏览器 E2E 验证）；`0.4.0-rc.2` 已按官方升级指南逐项核对（未重跑 E2E） |
| `engines.dsh` | `>=0.3.0-rc.2 <0.4.0-0`（0.3.x）与 `>=0.4.0-alpha.1 <0.5.0-0`（0.4.x） |
| `engines.node` | `>=24.9`（DSH 0.3/0.4 自身要求 Node `^24.22.3` 或 `>=26.13.1`，由宿主校验） |
| Client React | `^19.3.1`（从浏览器共享模块表取得，不打包 React） |

0.8.0 → 0.9.0 的适配内容：Client 工厂 id 改为 scoped 包名（决定性修复）；本地 `install.ps1` 改为 scoped 挂载；`engines.dsh` 明确声明；`health.version` 跟随发版。0.2.2 的右键菜单前缀、CSS 锚定菜单、窗口区域等改动不影响本插件（它只用自己的浮层，不用全局菜单/拖拽区域）。

0.9.0 → 0.10.0：地图节点卡片新增 `🗑` 删除按钮（悬停/选中时显示，danger 样式），复用浮窗的确认框与 `archiveSession` 路径；删除后子话题由 `buildForest` 提升到最近的可见父节点；中英文案统一为「删除 / 可从归档恢复」。Host 半侧无接口变化，`health.version` 跟随发版。

0.10.0 → 0.11.0：左侧栏工作区内的会话按 fork 父子关系缩进排列（只缩进、不画线，空白的「新会话」占位排到根层末尾，插件自己 fork 的新话题用本地 `dsh-mindmap.forkParents.v1` 兜底）；浮窗新增 `⛶` 最大化/`❐` 还原；地图改为覆盖默认 `conversation` cell，`activePanelId` 保持 null，修复启用本插件后 `dsh-better-sidebar` 原生右栏不显示的问题，并在地图工具栏加入「右侧栏」开关；切换左侧栏话题时关闭旧浮窗。`health.version` 跟随发版。

0.11.0 → 0.11.1：修复「侧栏显示三个层级、地图只有一个节点」。DSH 当前的普通 `sessions.fork()` 不写 session header 的 `parentSession`（只复制事件前缀），所以 `ctx.sessions.list` 快照里没有 `parentId`。侧栏树一直用插件的本地 fork 记录兜底，而 `buildForest` 只读 `parentId`，于是每一层都变成根；地图一次只画一棵树，选中的叶子就只剩自己。现在地图、侧栏树、详情「回到父话题」、轮次回退共用 `parentIdOf()`（`parentId` 优先，本地 `dsh-mindmap.forkParents.v1` 兜底）；`rememberForkParent` / `forgetForkParent` 会通知地图重算，因此刷新后、父记录晚到或换过节点时也会立刻长出完整层级；父链成环时把不可达节点提升为根，既不丢节点也不递归。`health.version` 跟随发版。

0.11.4 → 0.12.0：适配 DSH `0.3.0-rc.2`。客户端改用 React 19 共享模块表，修复 DSH 0.3 中会话草稿 `draftSnapshot` 变为语义对象后子话题标题读不到的问题；`conversation.content` factory 现在带 `[data-slot-factory]` 根元素并新增必填的 `onWorkspaceSelected`，浮窗布局和调用已同步；`/mindmap/api/turns` 改走带 access token 的共享请求路径；Host 的 `ProjectionSnapshot` 改为读取 `projections.values`；列表摘要不再携带 `sessionStats` 时，地图为可见节点补拉完整投影以保留轮次/步骤数字；侧栏树的装饰跳过 DSH 0.3 嵌套工作区包装，避免把子工作区当成会话行。交互上新增：拖拽不再选中节点文本并可从卡片开始平移；右键/双指点击用约 300ms 动画适配视图；适配后单击节点居中并恢复到默认 100% 尺寸；滚轮或键盘缩放后单击节点只居中、不改尺寸；`+`/`-` 每次以鼠标位置为中心缩进一步。

0.12.0 → 0.12.1：更新 dshmarket/README 简介与大型工程示例思维导图 `docs/preview-large-project.png`，`screenshots.json` 以它作为首图；包描述改为包含「大型工程按分支隔离上下文，避免上下文爆炸」与快捷操作的一句话介绍。无运行时代码变化，版本号与 `health.version` 跟随发版。

0.12.1 → 0.12.2：把 `engines.dsh` 从 `^0.3.0-rc.2` 改为显式范围 `>=0.3.0-rc.2 <0.4.0-0`，确保当前 DSH `0.3.0-rc.2`（以及同版本线的预发布/正式版本）明确落在声明范围内，避免 dshmarket 兼容筛选因预发布范围解析差异隐藏插件；`engines.node` 放宽回 `>=24.9`（插件代码本身不依赖 24.22.3 专有 API，DSH 0.3 的 Node 要求由宿主自行校验）。无运行时代码变化，版本号与 `health.version` 跟随发版。

0.12.2 → 0.12.3：大树性能优化。`layoutTree` 预计算每个节点的完整后代数，消除 `NodeCard` 每次渲染递归统计子树的 O(N²) 开销；`NodeCard` / `MapEdges` 改为字段级 memo 比较，节点操作回调保持稳定，打开删除确认框或后台摘要/投影更新时不再重渲染整棵树；左侧栏树装饰器改用带间隔的 `order` 局部赋值、缓存已排序行与缩进，并把 DOM 观察范围收敛到结构性变更，删除/新增节点不再全量写侧栏样式；摘要缓存按增量 id 拉取，投影请求按可见树 id 去重，自动标题写回避免在每个会话列表快照上做无意义的异步空转。

0.12.3 → 0.12.4：修复 DSH 0.3 下点 `+` 新建子话题时「浮窗空白、没有父话题历史，侧边栏要到会话完成才出现」的问题。`ctx.sessions.fork()` 返回的新子会话在客户端先是 `blank: true` 的占位行，而 DSH 侧栏会隐藏空白会话、对话正文在空白阶段会显示 hero；子会话即使继承了父会话的已完成轮次，也会被这两个判断误伤。现在 fork 后先 `refreshProjections(childId)` 再 `refresh()`，用 Host 的投影与列表摘要把继承历史的子会话立即判为非空白，再打开浮窗；普通 `+` 若父节点没有已完成轮次，改为 fork 到父节点最后一个已观察事件（保留已有历史），只有父节点完全没有事件时才保留 `atSeq: 0` 的轻量空种子；子话题发送第一条消息后，`running` 也会触发 settle 并显示到地图，不再等列表的 `updatedAt`；关闭未发送的子话题草稿仍归档，已运行的子话题不会被误归档。Host 无接口变化；`health.version` 跟随发版。

0.12.4 → 0.12.5：修复两个子话题草稿问题。① 浮窗只显示官方 Chat 的「加载更早」空窗：DSH 0.3 打开 seeded child 时先落在它自己的后缀（只有 fork 标记），继承的历史要通过「加载更早」逐页取；插件在浮窗打开后通过 `SessionReference` 的 `loadOlder()` 自动预载最多 3 页更早历史并消费页面，父话题的对话会直接出现在浮窗里，不再需要先点历史按钮。② 点侧栏的子话题后地图跑到另一个工作区：DSH 的 `dsh.sessions.current` 才是当前选择，`retainedBy.mainView` 在切换瞬间可能同时持有新旧两个引用；地图现在优先读取持久化的当前选择，选择草稿子话题时也会让它在图上显示。子话题 fork 改用 DSH 的 `increaseTitle` 生成可区分的草稿标题（例如「标题 2」），首条消息后仍按问题重命名；标题递增失败但子会话已创建时保留这个子会话，不再额外创建一个孤儿。Host 无接口变化；`health.version` 跟随发版。

0.12.5 → 0.12.6：修复浮窗不跟随新子会话、发消息后仍空白的问题。DSH 0.3 的 `conversation` 绑定只有在某个 Session 引用持有 `conversation` retain facet 时才跟随事件流；浮窗之前调用 `retain` 没有传 `facets: { conversation: true }`，所以子会话的消息和状态写进了 Session，浮窗却不刷新，只能靠切到侧栏/主页重新打开才看到。现在浮窗（以及没有 `uiWorkspace` 时 `openSession` 的兜底）都持有 conversation facet；浮窗还直接订阅它绑定的 Session 快照，以 `promptAttempted/running` 作为“首条消息已发送”的信号触发 settle，不再等可能缺失或滞后的客户端列表行。配合 0.12.5 的预载、当前选择与递增草稿标题，子话题发送后浮窗应立即显示新消息、地图立即出现该节点并切换到正式对话。Host 无接口变化；`health.version` 跟随发版。

0.12.6 → 0.13.0：地图工具栏新增「导出图片」，把当前根话题的整棵树导出为高清 PNG。导出使用 Canvas 2D 重新绘制卡片、连线、徽标与状态，默认 2 倍分辨率、包含折叠分支、跟随当前 DSH 亮/暗主题并自动补上不透明背景；不写入会话日志、不调用模型，也不改变地图状态。大图按 16384 像素最大边和 64M 像素预算缩放，文件名使用根话题标题加本地时间戳。Host 仅更新 `health.version`，无接口变化。

0.13.0 兼容性范围：把 `engines.dsh` 与四个 `@deepseek-ai/dsh-*` peer 范围放宽为同时覆盖 0.3.x 与 0.4.x，以便 DSH 升级到 `0.4.0-rc.2` 后插件仍能被加载。按官方升级指南核对：本插件使用的 `ctx.sessionQuery` 读取接口、`ctx.llm.prepareCall`、`defineTool`、Client slots、`sessions.*` 与 `uiWorkspace.openSession/openWorkspace/archiveSession` 在 0.4.0-rc.2 中保持可用；不使用被移除的 `Workspace.path`、`workspace/follow`、`session/page`、`session-search`、`timer` 等接口。`session.fork` 不再继承崩溃轮次内存结束事件这一变化，已由现有的 `session/fork-unavailable` 回退与显式 `atSeq` 路径覆盖。运行时代码无改动，未在 0.4 上重跑真实浏览器 E2E。

### 复用的 DSH 扩展点

| 位置 | 扩展点 | 用途 |
|---|---|---|
| Host | `ctx.webServer.register({ kind: 'prefix', path: '/mindmap/api' })` | 给页面提供 summaries / summarize / health 三个本地接口 |
| Host | `ctx.sessionQuery.observeSession()` | 读取完整原始日志，切出每轮 `startSeq/endSeq` 供回退 |
| Host | `ctx.sessionQuery.readSurface()` / `readTitleSnapshots()` / `listSessions()` | 读取任意冷/热会话的模型表层、标题与父子关系，不需要打开会话 |
| Host | `ctx.llm.prepareCall()` + `prepared.stream()` | 总结调用；默认复用该会话最后一次请求记录里的 provider/model，插件不引入第二个模型客户端 |
| Host | `ctx.tools.register(defineTool(...))` | 注册只读工具 `mindmap_topics`，让模型直接读话题树 |
| Client | `main` keyed slot（默认 `conversation` cell，priority -1）+ `sidebar.panellist` | 地图占据默认会话主区域，同时保留原生右侧栏；侧边栏入口只做重定向 |
| Client | `SessionProvider` + `renderFactorySlot('conversation.content')` | 在浮窗里渲染官方会话正文、输入框、附件、权限、模型/推理 |
| Client | `uiWorkspace.openSession` guard + 默认 `conversation` cell | 地图优先：左栏选会话不切走主区域；`activePanelId` 保持 null 让右栏可见 |
| Client | `ctx.sessions.list` | 实时会话树、标题、`sessionStats`（轮次/步骤）、运行状态 |
| Client | `ctx.sessions.fork()` / `rename()` | 建子话题、命名 |
| Client | `ctx.get('uiWorkspace').openSession()` / `archiveSession()` | 打开任意话题的对话 / 归档节点 |
| Client | `ctx.sessions.fork({ atSeq })` | 轮次回退：按轮次边界创建新前缀分支 |
| Client | `ctx.get('conversation').input.requestDraftInitialization()` | 把问题/摘要预填进目标会话的输入框 |
| Client | `ctx.locale` | 中英文案 |

### 数据流

```text
┌──────────────────────────── 浏览器 ────────────────────────────┐
│ 话题地图 main panel                                             │
│  ├─ ctx.sessions.list ────────────► 实时树 / 标题 / 统计        │
│  ├─ POST /mindmap/api/summaries ──► 读取摘要缓存                │
│  ├─ POST /mindmap/api/summarize ──► 生成/刷新一个话题摘要       │
│  ├─ ctx.sessions.fork + rename ───► 新建子话题                  │
│  ├─ uiWorkspace.openSession ──────► 选中会话（guard 保持地图）  │
│  ├─ SessionProvider + factory ────► 浮窗里的官方会话正文         │
│  └─ conversation.input ───────────► 预填问题 / 带回结论         │
└───────────────────────────────┬────────────────────────────────┘
                                │ 同源 fetch（本地回环）
┌───────────────────────────────▼────────────────────────────────┐
│ Host 半侧                                                       │
│  ├─ sessionQuery：读表层、标题、血缘                             │
│  ├─ llm：按会话自己的 provider/model 调用一次总结                │
│  ├─ tools：mindmap_topics（只读话题树）                         │
│  └─ $DSH_HOME/storages/mindmap/summaries.json（摘要缓存）       │
└─────────────────────────────────────────────────────────────────┘
```

### 摘要的生成与缓存

- 缓存键是 `sessionId`，条目里带 `seq`（`readSurface().capturedThroughSeq`）、`topic`、`autoTitle`、`summary`、`open[]`、`title`、`titleSource`、`at`、`model`；
- 页面打开时先批量读缓存，再对“空闲、至少 1 轮、缓存落后于 `updatedAt` 或上次总结失败”的节点**逐个**生成，最多 3 个一批，避免一次打开就打一串模型请求；
- 同一 `sessionId` 的并发请求在 Host 侧合并成一个 Promise；失败的记录不会被当成有效缓存，下次会自动重试；
- 摘要提示词要求模型返回 `{"topic","summary","open"}`，只用该分支自己的对话，不虚构；调用时关闭思考（或选该路由最低的推理强度），避免推理 token 吃掉输出上限；完整 JSON 即使停在 `max-tokens` 也会被接受；
- 模型路由优先用会话最后一条 assistant 消息里的 `source.provider/model`，其次插件配置的 `provider/model`；
- 拿不到模型摘要时**不伪造概要**：卡片只显示标题，不再把首条用户输入（fork 会继承根话题的首条输入）当作概要；
- 摘要是**插件自己的元数据**，不写入会话日志，也不进入模型上下文。

### 自动命名

DSH 本身有 `session-title` 服务（默认取首条用户消息，官方还提供“随对话更新的标题”实验性 bundle）。fork 出来的子会话继承父标题并由 DSH 的 `increaseTitle` 递增为可区分的草稿标题（例如「标题 2」），因此本插件在子话题发送第一条消息时再用问题重命名它。

**标题只生成一次**：节点第一次成功总结时，Host 会把模型给出的 `topic` 冻结为 `autoTitle`；之后每轮对话仍然更新概要和待探索问题，但 `topic` / `autoTitle` 不再变化。fork 的标题只取该分支**自己拥有的第一个完整轮次**，会跳过继承自父话题的前缀，因此不会把根话题的问题当成所有子节点的标题。

地图/浮窗/侧栏标题的优先级：

1. 用户手动改过的标题（`titleSource: user`）始终优先；
2. 如果标题还是 DSH 的 `fallback`（首条用户消息的截断，fork 上通常是根话题的问题），或仍是较早的自动标题（`titleSource: provider`），则使用冻结的 `autoTitle`；
3. 摘要生成后标题又被改过（摘要里的 `title` 与当前标题不一致）时，旧 `autoTitle` 失效，回退到当前会话标题；
4. 还没有 `autoTitle`（首次摘要未生成或失败）时回退到会话标题；已有 `autoTitle` 的失败刷新仍保留标题，只隐藏概要。

**自动标题会保存到左侧栏**：客户端第一次拿到 `autoTitle`，且当前标题仍是自动标题、没有被用户改过时，会调用 DSH 的 `Session.rename()` 写回 `session/title`。写回前地图卡片会标 `AI 标题`；写回后左侧栏、地图卡片和浮窗标题同步，标题源变成 `user`，后续摘要不再改动它；用户手动改名永远优先，旧缓存标题不会覆盖新标题。

- 每个节点只自动写一次标题；写入成功后本次页面生命周期内不再尝试；
- 插件不会覆盖用户已有标题；旧的 v2 缓存升级时会把当时的 `topic` 迁移成 `autoTitle`，避免升级后再次批量改名；
- 想让侧边栏标题也随对话自动更新，在“设置 → 插件”里启用官方的 **随对话更新的标题**（`@deepseek-ai/dsh-experimental-session-titles-bundle`）。本插件写回标题后，该会话会被 DSH 的 `user` 标题钉住，不再被官方提供方刷新。

### 模型侧工具：`mindmap_topics`

Host 半侧注册了一个只读工具。模型在需要时可以看到：

```text
话题树（/ 表示分支层级；〔〕是自动总结）：
- TCP 学习 — 从三次握手开始理解可靠传输…
  - 三次握手 〔三次握手〕 — 解释了为什么两次不够…
    ←（当前话题）
  - 四次挥手 〔四次挥手〕 — …
```

它只返回标题、层级与已缓存的摘要，**不会**把其它分支的正文载入当前对话，因此让模型“知道树上有哪些话题”是廉价的。

---

## 安装

### 方式 A：本机 profile（推荐先这样试）

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1
```

脚本会：

1. 把包复制到 `%DSH_HOME%\profiles\desktop\node_modules\@zhengxiantai\dsh-mindmap`（**scoped 挂载名，与 npm 包名一致**）；
2. 在 `profiles\desktop\cordis.patch.yml` 末尾追加一行：

```yaml
- insert:
    - id: mindmap
      name: '@zhengxiantai/dsh-mindmap'
```

> **为什么本地也必须用 scoped 名**：DSH 的 client-modules 用**包名**给浏览器模块图建索引，`lib/client.js` 的工厂 id 必须等于包名。旧的 `node_modules/dsh-mindmap` 挂载会让 Host 半侧正常加载、Client 半侧在页面上报
> `client-modules: no registered factory for "@zhengxiantai/dsh-mindmap"`，整页停在「Failed to load plugins」。0.9.0 起本地挂载与 npm 安装统一用 scoped 名。

> **`-Force` 的边界**：它只复制 `lib/` 等文件，不改 profile 的依赖声明。本机 profile 的 `^0.11.0` 现在会解析到已发布的 `0.11.1`，后续 pnpm/插件安装会得到相同代码，只有本地尚未发布的改动会被覆盖。若要让本机持续跟随 registry，把依赖改为 `^0.11.1` 再执行一次 pnpm/插件安装；`install.ps1` 仍会打印这条警告。

启用 HMR 的 profile 会自动重组插件树，无需重启；否则重启 DSH。卸载：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\install.ps1 -Uninstall
```

装好后侧边栏会出现「**话题地图**」。

### 方式 B：作为 npm 包安装

发布到 npm 后（scoped 包名）：

```sh
dsh plugin --profile desktop add @zhengxiantai/dsh-mindmap
```

`package.json` 的 `dsh.bundle.patch` 会让 CLI 把本包追加进 `dsh.profile.bundles`，profile 启动时自动合并 `cordis.patch.yml` 里的那一行。也可以从本地目录/Git 仓库安装：

```sh
dsh plugin --profile desktop add D:\Projects\DSH-TREE\dsh-mindmap
```

### 方式 C：手动挂载

把整个目录复制到 `<profile>/node_modules/@zhengxiantai/dsh-mindmap`，**保留 `package.json` 里的 scoped `name`**（不要改名），再编辑 `<profile>/cordis.patch.yml`（若原文件是 `[]`，要先把它替换成列表）：

```yaml
- insert:
    - id: mindmap
      name: '@zhengxiantai/dsh-mindmap'
      config:
        autoSummarize: true
```

文件名、`node_modules` 目录名、挂载行名和 `lib/client.js` 的工厂 id 必须四者一致。

---

## 使用

1. 侧边栏点「话题地图」进入地图主区；左栏点击任意会话，主面板会保持地图并自动 root/聚焦到该话题。顶部「地图主区」按钮可以关闭这个行为，恢复 DSH 原来的“会话占主面板”；再点侧边栏「话题地图」会重新开启。地图模式下工具栏的「右侧栏」按钮可开合原生右栏（better-sidebar 的 tabs 就在里面）。
2. 点卡片让节点获得焦点；右侧出现详情，底部出现「提问新子话题」。
3. 按 `Ctrl+Shift+M`、点底部 CTA、或点卡片右上角 `+`：浮窗打开一个**子话题草稿**。它已经 fork 了当前节点的上下文，但还没有消息，因此地图上暂时不显示。
4. 直接在浮窗的官方输入框里输入问题并发送。发送成功后：
   - 地图上立即出现这个子节点；
   - 浮窗切到该子话题的普通对话模式，后续输入继续这个子话题；
   - 会话标题会取你刚才的问题（取不到时保留 fork 时的递增标题；用户手动改过的标题不会被覆盖）。
5. 浮窗占主面板大部分面积，四周约 28px，半透明 + 背景模糊，能隐约看到地图；标题栏可拖拽移动，拖任意边/角可改大小，尺寸会记住。`☰` 轮次、`−` 最小化、`⛶` 最大化/`❐` 还原、`↗` 在主页打开、`🗑` 删除当前节点、`×` 关闭；`Ctrl+Shift+M` 或顶部「浮窗」按钮隐藏/恢复同一个浮窗。关闭空白草稿会归档，隐藏不会。浮窗打开状态会在回合完成、页面刷新后保持；只有用户主动切换才改变。例外：切换思维导图（左侧栏选中另一个话题，或顶部根话题下拉）时会关闭浮窗，让新地图不被遮挡。
6. 重命名：卡片 `✎`、详情「重命名」、浮窗标题栏 `✎` 都会打开重命名窗口。保存后左侧栏、地图卡片和浮窗标题同步；在左侧栏重命名也会立刻反映到地图。
7. `☰` 轮次列表：选「从此轮重开」会创建一个只保留该轮之前历史的新节点，该轮及之后被切掉；旧节点归档，可恢复。
8. 删除节点：悬停卡片右上角出现 `🗑`（浮窗标题栏也有同款 `🗑`），点击先弹确认；只删除当前节点，子话题保留并接到最近的可见父节点下；删除后从侧栏和地图消失，可在归档中恢复。
9. 想查看/继续一个已有话题，而不是新建子话题：双击节点、点节点 `◱`、或详情「查看对话」；这个模式输入会继续当前话题。
10. 详情里的「轻量子话题」用 `atSeq: 0` 只带极简上下文；普通 `＋` / 快捷键默认继承最近一个完整轮次。
11. 回到父话题：详情面板的「↑ 回到父话题」会打开父话题的对话浮窗；若有摘要，可用「↩ 带回结论到…」打开目标话题选择框，用鼠标点任意话题，把摘要作为草稿追加到该话题输入框（不自动发送）。
12. 「总结全部」会依次为当前树里所有落后节点生成摘要；单个节点可「重新总结」。
13. 画布支持拖动平移、`Ctrl/⌘ + 滚轮` 缩放、`适配视图`；节点上 `−`/`+N` 折叠子树。
14. 导出图片：点顶部「导出图片」，当前根话题的整棵树（包括折叠分支）会保存为 `<标题>-YYYYMMDD-HHmm.png`；适合把学习笔记或工程分支图贴进文档。

---

## 配置

在挂载行里配置（都有默认值）：

| 键 | 默认值 | 含义 |
|---|---|---|
| `autoSummarize` | `true` | 允许自动摘要；`false` 时只响应 `force: true` 的手动请求 |
| `summaryMaxInputChars` | `12000` | 送给总结模型的对话字符上限（保留首条 + 最近若干轮） |
| `summaryMaxOutputTokens` | `1200` | 总结输出 token 上限（思考默认关闭；模型不支持关闭时也用较宽的上限） |
| `summaryTimeoutMs` | `60000` | 单次总结端到端超时 |
| `maxTopicsPerRequest` | `64` | 批量读缓存时的 id 上限 |
| `provider` / `model` | 省略 | 显式指定总结路由；省略时复用会话最后一次请求的路由 |
| `dataFile` | `$DSH_HOME/storages/mindmap/summaries.json` | 摘要缓存文件 |
| `trustedHosts` | `[]` | 额外的非回环 Host 白名单（一般不用） |

示例：

```yaml
- insert:
    - id: mindmap
      name: '@zhengxiantai/dsh-mindmap'
      config:
        provider: deepseek-account
        model: deepseek-flash
        summaryMaxOutputTokens: 500
```

---

## 数据与安全

- 摘要只保存在本机的 `DSH_HOME/storages/mindmap/summaries.json`；不写会话日志，不进入模型上下文。
- 发往模型的只有被总结分支的**文本片段**，且走 DSH 已配置的 provider/model；插件不直连任何第三方服务。
- 本地接口先过 Host/Origin fence：只接受回环 Host（或 `trustedHosts`）与同 authority 的浏览器请求，非本机 Host、跨站 `Origin` 或 `Sec-Fetch-Site: cross-site` 返回 403。
- `/health` 在该 fence 内负责发放随机访问 token（只在响应体里，不写 URL），其余接口要求 `x-mindmap-token` 或 DSH `connection.admit()` 认可的有效浏览器/API Peer。token 每次进程启动重新生成；跨站页面读不到同源 JSON，因此无法取得 token 调用接口。
- 真实 DSH 页面使用 DSH 的 `HttpOnly` 会话 cookie 通过 `connection.admit()`；桌面 IPC 场景同时发送进程 token。两者都不写入会话日志。
- 首次打开地图不会给所有历史会话发模型请求：只对“空闲、至少 1 轮、12 秒未更新、30 天内、缓存落后”的节点最多 3 个一批地生成。

---

## 已知限制

- **浮窗没有官方 header**：标题、面包屑、视图 tab（对话/轨迹）、会话菜单、Open In 不在 `conversation.content` 里；浮窗用自绘精简标题栏。要完全一致需要上游导出 `conversation.surface` 或 fork layout。
- **依赖内部 factory**：`conversation.content` 的机制是公开的 Component Factory，但具体名字/入参是 `ui-conversation` 内部契约；DSH 升级可能变化。插件有回退，但需要版本回归。
- **删除按钮是归档**：DSH 目前只暴露 `archiveSession`，没有公开的永久删除会话 API；地图卡片的 `🗑` 和浮窗的 `🗑` 都从侧栏和地图移除，日志保留、可恢复。要彻底删除会话文件，需要在归档后手动清理 `DSH_HOME/sessions/...`，不建议由插件自动做。
- **轮次回退会切掉“这一轮及之后”**：它走 fork 前缀，不是原地删日志；不能只删中间一轮而保留后面的轮次。回退节点是新 id，旧节点归档，不是同一个节点原地改内容。
- **轮次列表来自完整原始日志**：`/mindmap/api/turns` 用 `observeSession` 读取，可能比普通摘要的 surface 更重；只在打开 `☰` 时按需读取。
- **子话题草稿是提前 fork 的**：按快捷键/点 `+` 时就会复制父会话前缀，这样输入框一打开就带完整上下文；未发送就关闭会归档这个草稿。如果进程在草稿期间退出，可能留下一个空白/继承历史的会话，需要手动归档。
- **子话题标题**：fork 时由 DSH `increaseTitle` 递增为草稿标题；发送时插件从输入框 draft 取问题并重命名；取不到 draft（例如纯附件发送）时保留这个递增标题；用户点名后以用户标题为准。
- **右侧栏/底栏**：better-sidebar 的右栏 tabs 和底部工作台是独立 slot，会继续停靠；地图模式下可用地图工具栏「右侧栏」按钮开合；浮窗只占地图区域。
- **地图优先 guard**：左栏点击通过包装 `openSession`；地图占用默认 `conversation` cell，不额外切 global panel。若另一个插件也以同优先级覆盖 `conversation`，会与 keyed slot 的 cell 唯一性冲突；本插件使用 priority -1，通常低于其他扩展。
- **节点是会话，不是消息**：地图上一条分支对应一个 fork 出来的会话。消息级节点（在任意一条回复处分叉）是下一步工作。
- **左侧栏树依赖 parentId**：DSH 会话列表快照若没有给某个 fork 提供 `parentId`，插件会用本地 fork 记录兜底；两条都没有时该行按根节点平铺，不猜测父子关系。
- **普通 fork 的父链是插件本地记忆**：DSH 当前的 `sessions.fork()` 不会在子会话 header 写 `parentSession`，事件日志里也没有源会话 id，因此插件无法从会话文件可靠重建普通 fork 的亲缘。侧栏缩进与地图层级共享浏览器 localStorage 的 `dsh-mindmap.forkParents.v1`；清空站点数据、换浏览器或换机器后，普通 fork 会按根节点平铺（旧版本 DSH 写入 `parentSession` 的会话和 subagent 不受影响）。
- **fork 语义**：“继承”模式切在最后一个完整轮次，因此当前未完成的回合不会进入子话题；“轻量子话题”切在 `atSeq: 0`，只保留源会话的第 0 个事件（通常是系统提示）作为种子，不额外注入父摘要。
- **摘要有 token 成本**：默认只在空闲且至少有 1 轮时自动生成；长会话首次打开会逐批产生费用。
- **标题来源**：用户手动改过的标题始终优先；DSH 的 `fallback` 标题（首条用户消息截断）和较早的自动标题（`titleSource: provider`）会用冻结的 `autoTitle` 替换。首次拿到自动标题后，客户端会写回 `session/title`，因此左侧栏、地图和浮窗同步；写回后标题源变成 `user`，后续摘要不再改它。若写回失败（权限/会话已归档），卡片仍显示自动标题，但侧栏保持旧标题；刷新后可重试。
- **一次只展示一棵树**：顶部下拉切换根话题；没有把全部根铺在一张画布上的模式。
- **导出格式与范围**：「导出图片」只导出当前根话题的树为 PNG（折叠分支自动展开），不导出 SVG/PDF，也不把多个根话题合并到一张图；超大图会按 Canvas 上限缩放。
- **没有拖拽改父级**：会话树由 DSH 的 fork 关系决定，插件不伪造血缘。
- **HMR**：修改 `cordis.patch.yml` 可热挂载；修改 `lib/client.js` 需要页面刷新或启用 `dsh-client-hmr` 的重建监听。

---

## 开发与验证

```text
dsh-mindmap/
├─ package.json          # dsh.bundle / dsh.client 声明
├─ cordis.patch.yml      # bundle 通道的挂载行 + 默认配置
├─ lib/index.js          # Host：路由、摘要、缓存、工具
├─ lib/client.js         # Client：地图主区 + 浮窗 + 侧边栏入口（无构建步骤）
├─ install.ps1           # 本机安装/卸载
├─ docs/preview.png
├─ docs/preview-float.png
└─ test/ (仓库根)         # host.test.mjs / client.test.mjs / cdp-*.mjs
```

本包**不需要构建**：Host 是原生 ESM；Client 直接按 DSH 的模块加载器格式（`window.__ModuleLoader__.load({ id, factory })`）手写，`factory` 内 `require('react')`，导出 `apply` / `inject`。

仓库根的验证脚本（完整分层说明见 [`test/TESTING.md`](../test/TESTING.md)）：

```powershell
# 契约测试：不需要 DSH，不调用模型
node test/host.test.mjs     # 假 Cordis ctx：路由、摘要、缓存、工具、Host fence
node test/client.test.mjs   # VM 中执行浏览器 bundle：slot 注册、树/布局、静态渲染

# 真实 Host 冒烟：临时隔离 home，10 项 HTTP 检查
powershell -NoProfile -ExecutionPolicy Bypass -File .\test\smoke-host.ps1

# 真实浏览器：headless Chrome + CDP，73 项 UI 检查并截图
powershell -NoProfile -ExecutionPolicy Bypass -File .\test\e2e-browser.ps1
```

手工 CDP 脚本（需要自己先启动一个 test Host 并拿到 CDP 端口）：

```sh
node test/cdp.mjs 9333 out.png            # 打开面板、切根、截图
node test/cdp-real-content.mjs 9340       # 真实会话：切根、聚焦、打开浮窗、截图
node test/cdp-child-send.mjs 9350         # 真实会话：建子话题草稿、输入并发送、看子节点出现
node test/cdp-rewind-test.mjs 9370        # 真实会话：☰ 轮次列表 → 从此轮重开 → 旧节点归档
```

已验证：

- 在真实 DSH Web Host（`dsh --profile <test> --port ...`）中挂载成功，`/mindmap/api/health` 返回 200；
- 用真实会话与真实模型（`deepseek-account/deepseek-flash`）生成摘要，缓存落盘；
- 在 headless Chrome 中打开面板、切换根话题、浮窗草稿、快捷键隐藏/恢复、空白草稿不上图；
- 浮窗 `🗑` 的确认/取消/归档流程通过；归档后的子话题不再出现在地图；地图卡片 `🗑` 的确认/取消与真实删除也通过（删除后节点从地图消失）；
- 在真实会话上打开子话题浮窗，输入框、`+` 添加文件、完全权限、DeepSeek-V4.1-Flash / 1017 / Max 全部渲染；输入一条消息并发送后，地图节点数从 4 变为 5，浮窗切换到该子话题；
- 在真实会话上打开 `☰` 轮次列表，列出 12 轮；从第 1 轮重开后创建新节点并归档旧节点，地图节点数 5 → 6，旧节点不上图；
- 真实子话题发送后等待回合完成：浮窗保持打开、从 child 切到 chat、标题取问题；轮次完成后没有关闭；
- 默认浮窗在地图内留 28px；拖动右下角缩放到 `958×662` 后写入 `dsh-mindmap.float.v2`，下一次打开仍是 `958×662`；
- 浮窗 `⛶` 最大化后铺满地图面板并隐藏八向缩放手柄；`❐` 还原到最大化前的尺寸；
- 地图模式下点工具栏「右侧栏」能打开 DSH 原生右栏（宽度恢复，better-sidebar 的 tabs 可见），再点收起；
- 页面刷新后：打开着的浮窗恢复、隐藏着的浮窗保持隐藏；
- 地图/浮窗的重命名窗口保存后，节点标题和浮窗标题立即变成新标题；同一路径写回 DSH session title，侧栏重命名会走相同同步；
- 在真实会话上打开普通对话浮窗、最小化、还原、在主页打开、左栏点击保持地图均通过；
- 上述测试产生的临时 profile、子会话与缓存已清理。

---

## 后续路线

1. **消息级节点**：在任意 assistant 回复处插入子话题（`fork({ atSeq })` 已支持精确事件边界），地图从“会话树”升级为“讨论树”。
2. **自动上下文桥**：子话题结束时，可选择自动把摘要作为父会话的下一条 `developer/message` 注入，而不是草稿。
3. **自动分支建议**：从用户的“什么是/为什么/展开说说”里识别候选子话题，一键分叉。
4. **压缩联动**：节点上直接调用 `ctx.compaction.compactNow(session)`，在长分支上做上下文预算管理。
5. **多根画布**：把多个根话题铺在一张图上，结合已有的单根高清 PNG 导出作为学习笔记。
