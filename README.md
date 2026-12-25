# nanatokaoru

《奈奈与薰的SM日记》中文读者站：**漫画在线阅读、逐话小说文稿、世界观资料**三块内容装在一个 Vue 3 纯静态前端里，由 GitHub Actions 构建后发布到 GitHub Pages。

线上地址：<https://nanatokaoru.github.io/>

- 没有后端：没数据库、没登录，内容在构建期全部确定（`src/data` 的 JSON/TS 数据 + Markdown 子集）
- 内容量级：本篇 / 夏日篇 / 高校篇三部漫画，本机 `public/image/` 约 4 GB、1.1 万张原图（部署前由 CI 压成 WebP）；小说文稿 236 话
- 移动优先：阅读页有「左右翻页」和「竖向连续滚动」两种排法，翻页进度、已读标记、续读位置都存在本地

## 页面与路由

| 路由 | 页面 | 作用 |
| --- | --- | --- |
| `/` | HomeView | 三部专题入口，带整篇阅读进度 |
| `/part/:part` | PartView | 分卷目录、章节卡、已读标记、「跳到第 N 话」未读入口 |
| `/part/:part/gallery/:kind` | GalleryView | 封面 / 彩页图册，v-viewer 放大 |
| `/read` | ReadView | 阅读器：翻页与竖排、日文/中文切换、对开、双击放大、键盘与触控翻页 |
| `/novel`、`/novel/:part/:id` | NovelIndexView / NovelView | 236 话小说文稿，分篇目录与正文页 |
| `/world`、`/world/article/:slug` | WorldView / WorldArticleView | 人物、地点、关系图、地图，以及原著拆解六篇 |
| `/search` | SearchView | 本地搜索索引，命中结果分批渲染并标出已读 |
| `/config`、`/world/edit` | ConfigView / WorldEditView | 仅 DEV 存在的调试页与世界观编辑页 |

## 技术栈

- Vue 3.5（`<script setup>`）+ TypeScript 5.8 + Vite 6 + vue-router 4（路由全部懒加载）
- 状态：composable + `localStorage`（Pinia 装了但没用上）
- 构建期插件：`chapterConfigPlugin` 注入章节配置、`novelManifestPlugin` 注入文稿清单
- 看板娘：pixi 6 + pixi-live2d-display，加载 Cubism 3/4 模型
- 测试：Vitest（jsdom）20 个 spec / 122 个用例；Playwright 跑 e2e
- 部署：GitHub Actions → GitHub Pages，CI 用 Node 22

## 快速开始

```sh
npm ci
npm run dev        # 本地开发，含 /config、/world/edit 调试路由
npm run build      # vue-tsc 类型检查 + vite build，产出 dist/
npm run preview    # 预览 dist/（重新 build 后不用重启，刷新即可）
npx vitest run     # 全量单测，约 10s
npm run test:e2e   # Playwright，首次需先 npx playwright install
npm run lint       # ESLint
```

`.vue` 的类型提示靠 VSCode + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar)（记得关掉 Vetur）；类型检查用 `vue-tsc` 而不是 `tsc`。

耗时参考：`npm run build` 约 2.5–4.5 分钟（含类型检查，`dist/` 里是 4 GB 级图片）；只跑 `vite build` 三四十秒，但**没有类型检查**，不能当发布用的构建。

## 目录结构

| 路径 | 作用 |
| --- | --- |
| `src/views/` | 页面组件，与路由一一对应，也是唯一读 URL 参数的层 |
| `src/components/` | 复用组件；`reader/StripReader.vue` 是阅读器核心（翻页 / 竖排） |
| `src/composables/` | 主题、标题、阅读偏好、续读进度、已读标记 |
| `src/data/` | 数据层：清单 JSON + 纯函数查询，可整层单测 |
| `src/data/novel/chapters/` | 236 话文稿源文件，构建期被扫成清单 |
| `src/assets/` | `base.css` 设计 token 与 `main.css` 全局类，改样式先看这里 |
| `public/image/` | 漫画原图（入库）；`public/thumbs/` 是列表缩略图与 LQIP 垫底图（入库产物） |
| `public/live2d/` | 看板娘模型与 Cubism Core 运行时 |
| `scripts/` | 压图、缩略图、宽高比、搜索索引、sitemap、体积检查 |
| `docs/agent/` | 给人和代理的细则：正文语法、UI 规范、部署、文稿规范 |
| `.ai-readme/repo-wiki/` | 项目知识库，入口见其 `INDEX.md` |

## 数据与图片流水线

原图入库、成品不入库：CI 在构建前把 `public/image/` 压成 WebP，删掉没被引用的图，并回写 `src/data` 里的路径。

```sh
npm run aspects       # 重新生成 page-aspects.json（每页宽高比，阅读器靠它排版）
npm run art:webp      # 封面/彩页转 WebP
npm run catalog:meta   # 生成 catalog-meta.json
npm run search:index   # 生成搜索索引（话名、文章标题、角色/地点名）
npm run world:split    # 拆世界观分析为按 slug 的独立数据
```

其余脚本在 `scripts/`：`make_thumbs.py`（列表缩略图）、`make_lqip.py`（32px 垫底图）、`shrink_for_pages.py`（压图主流程）、`check_dist_size.mjs`（体积闸门）、`make_sitemap.mjs`、`novel-status.mjs`（文稿进度）。

两个容易踩的点：列表缩略图与 LQIP 是**入库产物**，新加一话漏补时 `thumb()` 会静默回落到整页扫描图；`src/data` 里新增的 `/image/...` 路径必须能被 `shrink_for_pages.py` 的 `referenced_image_urls()` 认出来，否则会被当成未引用图片删掉。

## 部署

推 `main` 触发 `.github/workflows/static.yml`，串行跑：lint → vitest → 缩略图齐备检查 → 压图（按「原图 + 数据 + 脚本」哈希缓存，命中就整步跳过）→ 补 LQIP → sitemap → 搜索索引 → `npm run build` → 体积检查 → 上传并部署。

- GitHub Pages 单站点上限 1 GB，`scripts/check_dist_size.mjs` 超 800 MB 警告、超 950 MB 直接失败
- 纯文档改动不影响产物，commit message 加 `[skip ci]`，别白跑一次构建
- 推之前本地必须过 `npm run build` + `npx vitest run`，所有改动攒成一次推送，避免多触发一次完整构建
- 直连 `github.com:443` 常常不通，本仓历史上走 Git Data API 推送，步骤见 `docs/agent/deploy.md`

## 看板娘（Live2D）

右下角的看板娘由 `src/components/Live2dWidget.vue` 渲染，用 [pixi-live2d-display](https://github.com/guansss/pixi-live2d-display) 加载 Cubism 3/4 模型：

- 模型文件：`public/live2d/nanakaoru/`，入口 `nanakaoru.model3.json`，纹理在 `nanakaoru.4096/texture_00.png`
- 渲染参数、台词、表情/动作反应：`src/live2d/config.ts`（`hiddenRoutes` 决定哪些页面不显示）
- Cubism Core 运行时：`public/vendor/live2dcubismcore.min.js`，由 `index.html` 提前加载（按 Live2D 官方许可作为可再分发代码随站点发布）
- 交互：点击换表情说话、拖拽换位置、右上角收起；位置与收起状态存在 `localStorage`，阅读页自动隐藏，窄屏等比缩小

换模型时把 `model_pkg` 里的 `*.model3.json`、`*.moc3`、`*.physics3.json`、`*.cdi3.json`、`*.motion3.json`、`*.exp3.json` 和纹理目录放进 `public/live2d/<名字>/`，再把 `live2dConfig.modelUrl` 指过去；`*_4.5.cmo3`、`.can3`、`.psd` 这类编辑源文件不要放进 `public/`，否则会被一起部署。

## 世界观 · 原著拆解

`/world` 页顶部的「原著拆解」把对原作的分析分成六篇，每篇一个独立页面 `/world/article/<slug>`：

- 正文数据：`src/data/world-analysis.json`（`slug`、`kicker`、`title`、`summary`、`body`），加载与查询在 `src/data/worldAnalysis.ts`
- `body` 只支持轻量 Markdown 子集：`##` / `###` / `####` 标题、`- ` 与 `1. ` 列表、`|` 表格、`**加粗**`，由 `src/components/ProseContent.vue` 渲染
- 文章页 `src/views/WorldArticleView.vue` 带上一篇/下一篇与来源说明；路由在 `src/router/index.ts` 的 `world-article`

新增一篇时往 `world-analysis.json` 的 `articles` 里加一条即可，卡片列表和前后篇会自动更新。

## 开发约定

动手前先读 [AGENTS.md](./AGENTS.md)，它是本仓的作业说明；下面是五条最容易被忽略的硬规则：

1. **摘录不改写**：访谈与拆解是原文的完整翻译/誊录，编号、小标题、脚注、资料栏、`回到目录` 都要保留
2. **配图一张不漏**，同一 URL 的重复图只留一处
3. **版式能复用就复用**：边框面板、层间箭头、资料栏、图注、来源胶囊都有现成语法（`docs/agent/prose-syntax.md`）
4. **排版只许纯 CSS**：不用 JS 逐字测量行盒控折行
5. **先预览后推送**：本地 build + 预览（必要时开 frp 隧道）给用户确认后才推远端

另外：禁止 `git add -A`（工作区常有无关脏文件），不得用 `git checkout` 覆盖尚未入库、正在编辑的文件。

## 文档地图

- [AGENTS.md](./AGENTS.md)：作业说明、目录地图、五条硬规则、已知坑
- `docs/agent/prose-syntax.md`：正文 Markdown 子集与版式语法
- `docs/agent/ui-conventions.md`：设计 token、断点、卡片网格、阅读器（含三段预加载半径、竖排连续滚动）、手机状态栏与安全区
- `docs/agent/deploy.md`：本地预览、推送流程与三道自检、发布状态查询、事故处理
- `docs/agent/novel-syntax.md`、`novel-plan.md`、`novel-omissions.md`：小说文稿的格式规范、分话计划与尺度留痕台账
- `.ai-readme/repo-wiki/INDEX.md`：项目知识库总入口（结构与架构、组件接口、状态管理、测试、内容维护手册、图片流水线、历史经验）

## 版权

站内漫画图像、文稿与资料的著作权归原作者与出版方所有，本站仅作中文阅读与资料整理之用。
