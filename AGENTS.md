# AGENTS.md

给在本仓库工作的 AI 代理（以及新加入的人）的作业说明。**动手前先读完这一页**，再按需读 `docs/agent/` 下的三份细则。

- 站点：《奈奈与薰的SM日记》读者站，Vue 3.5 + Vite 6 + TypeScript，纯静态（GitHub Pages）。
- 线上：<https://nanatokaoru.github.io/>　仓库是本目录。
- 内容语言：简体中文；正文引用日文原文时保留原文用「」括起。

## 1. 常用命令

```sh
node node_modules/vite/bin/vite.js dev        # 开发（含 /config、/world/edit 调试路由）
node node_modules/vite/bin/vite.js build      # 构建，约 30–40s，dist/ 含 4GB 漫画图
node node_modules/vitest/vitest.mjs run       # 单元测试，17 文件 / 90 项，约 9s
node node_modules/vite/bin/vite.js preview --host 0.0.0.0 --port 4173 --strictPort
```

`npm run build` 会先跑 `vue-tsc`（更慢）。改完前端至少要过 **build + vitest** 两关；改 `.vue` 模板或数据后建议再按第 6 节截图自查。

## 2. 目录地图

| 路径 | 作用 |
| --- | --- |
| `src/views/` | 页面级组件：`HomeView` `PartView` `GalleryView` `ReadView` `WorldView` `WorldArticleView` |
| `src/components/` | 复用组件；`ProseContent.vue` + `prose.ts` 是正文渲染与解析的唯一入口 |
| `src/data/` | 纯数据与查询函数：`world.ts`（人物/地点/关系）、`world-analysis.json`（拆解与访谈正文）、`worldAnalysis.ts`、`catalog.ts`、`volumeBiblio.ts` |
| `src/live2d/config.ts` | 看板娘尺寸、台词、`hiddenRoutes` |
| `src/router/index.ts` | 路由表；`/config`、`/world/edit` 只在 DEV 存在 |
| `src/assets/base.css` | 设计变量（颜色 / 圆角 / 阴影 / 字体 / 动效时长），**改样式前先看这里** |
| `public/image/` | 站内图片；访谈配图按 `public/image/interview/<slug>/` 一个目录一篇 |
| `docs/agent/` | 给代理的细则：正文语法、UI 规范、部署 |

## 3. 五条硬规则

1. **摘录不改写。** 采访与拆解是原文的完整翻译/誊录，禁止摘要、缩写、重排语序；原文的编号（(1)–(23)）、小标题、脚注 `※1`、资料栏、`回到目录` 都要保留。
2. **配图一张不漏。** 原页出现的图（含脚注里的小封面）按原位置插入；同一 URL 的重复图只留一处。
3. **版式能复用就复用。** 边框面板、层间箭头、资料栏、脚注、图注、来源胶囊都有现成语法（见 `docs/agent/prose-syntax.md`），不要压平成普通段落。
4. **排版只许纯 CSS。** 禁止用 JS 逐字测量行盒来控折行；`text-wrap: balance` 只用于短标签，卡片与长标题不用它。
5. **先预览后推送。** 改完先本地 build + 预览（必要时开 frp 隧道）给用户看，**用户确认后**才推远端；见 `docs/agent/deploy.md`。

## 4. 内容改动的最小路径

- 新增一篇拆解/访谈：往 `src/data/world-analysis.json` 的 `articles` 尾部追加一条，`slug` 唯一、`kind` 为 `"excerpt"`（访谈）或省略（拆解），并补 `source`；卡片列表、前后篇、分组会自动更新。
- 世界观页的第三组「采访 · 作者与作品自述」按 `GROUP_BOUNDS` 从第 13 篇起自动归入。
- 人物设定：`src/data/world.ts` 的 `WORLD_CHARACTERS`（无立绘的条目只写名字与一句简介，页面会渲染成虚线「档案未填」占位）。
- 单测在 `src/data/__tests__/`，断言顺序/条数/来源，加内容时同步改。

## 5. 已知坑

- **登录墙页面**：BookLive 之类的访谈页，`web_fetch` 只能拿到截断正文；要用已登录的浏览器标签读 DOM 全文。
- **`text-wrap: balance` 会切人名**：中文长标题用 `word-break: auto-phrase`，标题尾部的「（2011）」这类括号用 `.title-year` 单独 `nowrap`。
- **看板娘遮挡**：阅读页与文章页必须在 `live2dConfig.hiddenRoutes` 里；移动端 132×184，滚动时渐隐。
- **角色卡**：网格必须行内等高（`height:100%` + 文字块 `flex:1`），立绘要内缩 12px 加圆角，不能贴卡片边。
- **截图核验**：`chrome --headless --screenshot --window-size` 得到的窄屏图不可信，要用 CDP `Emulation.setDeviceMetricsOverride` + `Page.captureScreenshot`；全白图多半是 `page-enter-*` 过渡类残留。
- **推送**：直连 `github.com:443` 不通，只能走 Git Data API（见 deploy 文档）。

## 6. 交付自检

1. `vitest run` 全绿；2. `vite build` 成功；3. 1440 与 390 两个宽度各看一遍改动页（`/world`、`/world/article/<slug>`）；4. 只 `git add` 本次真正改动的文件（工作区常有无关脏文件，禁止 `git add -A`）。
<!-- AI-README:BEGIN —— 本区块由 ai-readme 自动生成与维护，请勿手改 -->

## 项目概述

《奈奈与薰的SM日记》中文在线阅读站：纯静态站点（Vue 3 + Vite），把漫画阅读、逐话小说文稿、世界观资料三块内容装进一个前端应用，由 GitHub Actions 构建后发布到 GitHub Pages。

- 三条阅读主线共用一套设计 token 与数据层：漫画阅读器、文稿阅读、世界观资料
- 无后端、无数据库、无登录，内容全部在构建期确定，数据为 JSON 与 Markdown
- 内容量级：本篇、夏日篇、高校篇三部，文稿 236 话；`public/` 图片本机约 4 GB，部署前由 CI 压成 WebP

## 开发命令

- 安装依赖：`npm ci`
- 启动开发服务器：`npm run dev`
- 运行单测：`npx vitest run`（watch 用 `npm run test:unit`）
- 构建（含类型检查，发布前唯一正确构建）：`npm run build`
- 本地预览产物：`npm run preview`
- 代码规范：`npm run lint` / `npm run format`

## 测试说明

- 测试框架：Vitest（jsdom）+ Playwright（chromium / firefox / webkit）
- 运行全量单测：`npx vitest run`；单个文件：`npx vitest run src/data/__tests__/catalog.spec.ts`
- 运行 e2e：`npm run test:e2e`（会自动起 dev 服务）
- 测试文件位置：与被测文件同级 `__tests__/`（`src/data`、`src/composables`、`src/components/reader`），e2e 在 `e2e/`
- 当前基线：18 个 spec / 93 个用例全绿

## 技术栈简介

- 语言：TypeScript ~5.8 + Vue 3.5 `<script setup>`，Node 22
- 框架：Vue 3 + vue-router 4（全部懒加载）；Pinia 仅安装未使用，状态放在 composable + localStorage
- 构建：Vite 6，两个构建期插件注入虚拟模块（章节配置、文稿清单）
- 其他：pixi 6 + pixi-live2d-display（看板娘）、v-viewer（图册放大）
- 包管理：npm，`package-lock.json` 已入库

## 关键目录

- `src/views/` - 10 个页面组件，与路由一一对应，也是唯一允许读 URL 参数的层
- `src/components/` - 可复用组件，`reader/StripReader.vue` 是横向翻页核心
- `src/data/` - 数据层：清单 JSON + 纯函数查询 + 构建期插件，可整层单测
- `src/composables/` - 主题、标题、阅读偏好、续读进度
- `src/assets/` - 设计 token（`base.css`）与全局类（`main.css`），改样式先看这里
- `public/image/` - 漫画原图；`scripts/` - 压图与清单生成脚本
- `docs/agent/` - 正文语法、UI 规范、部署流程等操作细则
- `.ai-readme/repo-wiki/` - 本知识库，索引见其 `INDEX.md`

## 边界约束

- 推送 GitHub 必须先经用户明确同意（用户说「推送」才推）；直连 443 不通，走 Git Data API
- 禁止 `git add -A` 或整目录添加：工作区常有未跟踪的 `azur_wallpaper_maker/`、`docs/superpowers/`
- 不得用 `git checkout` 覆盖尚未入库、正在编辑的文件
- 列表缩略图必须走 `thumb()` / `galleryThumb()`，并用 IntersectionObserver 自己卡懒加载（`loading="lazy"` 在 WebKit 不可靠）
- 颜色/圆角/阴影只用 `base.css` 的 token，断点只有 800px 与 720px
- 正文语法只改 `prose.ts` 与 `ProseContent.vue` 两处，改后跑 `worldAnalysis.spec.ts`
- 改主题键名要同步 `index.html` 内联脚本与 `useTheme.ts`

## 文档地图

完整项目简介在 `.ai-readme/repo-wiki/`，从 [.ai-readme/repo-wiki/INDEX.md](.ai-readme/repo-wiki/INDEX.md) 开始；按需深入：

- 代码组织/依赖 → `.ai-readme/repo-wiki/generated/项目结构.md`
- 技术选型/分层 → `.ai-readme/repo-wiki/generated/技术架构.md`
- 环境/启动/配置 → `.ai-readme/repo-wiki/generated/开发指南.md`
- 本仓怎么写 / 有什么可复用 → `.ai-readme/repo-wiki/generated/代码惯例.md`
- 系统如何运作（调用链/状态流转）→ `.ai-readme/repo-wiki/generated/核心流程.md`
- 状态与偏好存储 → `.ai-readme/repo-wiki/generated/状态管理.md`
- 组件 Props/Events → `.ai-readme/repo-wiki/generated/组件接口.md`
- 写测试 → `.ai-readme/repo-wiki/generated/测试框架.md`
- 业务背景/术语/规则 → `.ai-readme/repo-wiki/manual/业务知识.md`
- 往站点补内容（加图/加话/文稿/文章）→ `.ai-readme/repo-wiki/manual/内容维护手册.md`
- 图片体积/压缩/缩略图与 404 → `.ai-readme/repo-wiki/manual/图片流水线说明.md`
- 访问统计与隐私口径 → `.ai-readme/repo-wiki/manual/埋点与统计.md`
- 模块职责/协作边界 → `.ai-readme/repo-wiki/manual/边界定义.md`
- 踩坑记录（改代码前必读）→ `.ai-readme/repo-wiki/manual/历史经验.md`

<!-- AI-README:END -->
