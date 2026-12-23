# nanatokaoru

《奈奈与薰的SM日记》在线阅读站（Vue 3 + Vite，GitHub Pages 自动部署）。

> 在本仓库动手（人或 AI）先读 [AGENTS.md](./AGENTS.md)；正文语法、UI 规范、构建与推送分别见 `docs/agent/prose-syntax.md`、`docs/agent/ui-conventions.md`、`docs/agent/deploy.md`。

## 看板娘（Live2D）

右下角的看板娘由 `src/components/Live2dWidget.vue` 渲染，用 [pixi-live2d-display](https://github.com/guansss/pixi-live2d-display) 加载 Cubism 3/4 模型：

- 模型文件：`public/live2d/nanakaoru/`，入口 `nanakaoru.model3.json`，纹理在 `nanakaoru.4096/texture_00.png`
- 渲染参数、台词、表情/动作反应：`src/live2d/config.ts`
- Cubism Core 运行时：`public/vendor/live2dcubismcore.min.js`，由 `index.html` 提前加载（按 Live2D 官方许可作为可再分发代码随站点发布）
- 交互：点击换表情说话、拖拽换位置、右上角收起；位置与收起状态存在 `localStorage`，阅读页（`read`）自动隐藏，窄屏等比缩小

换模型时把 `model_pkg` 里的 `*.model3.json`、`*.moc3`、`*.physics3.json`、`*.cdi3.json`、`*.motion3.json`、`*.exp3.json` 和纹理目录放进 `public/live2d/<名字>/`，再把 `live2dConfig.modelUrl` 指过去即可；`*_4.5.cmo3`、`.can3`、`.psd` 这类编辑源文件不要放进 `public/`，否则会被一起部署。

## 世界观 · 原著拆解

`/world` 页顶部的「原著拆解」把对原作的分析分成六篇，每篇一个独立页面 `/world/article/<slug>`：

- 正文数据：`src/data/world-analysis.json`（`slug`、`kicker`、`title`、`summary`、`body`），加载与查询在 `src/data/worldAnalysis.ts`
- `body` 只支持轻量 Markdown 子集：`##` / `###` / `####` 标题、`- ` 与 `1. ` 列表、`|` 表格、`**加粗**`，由 `src/components/ProseContent.vue` 渲染
- 文章页：`src/views/WorldArticleView.vue`，带上一篇/下一篇与来源说明；路由在 `src/router/index.ts` 的 `world-article`

新增一篇时往 `world-analysis.json` 的 `articles` 里加一条即可，卡片列表和前后篇会自动更新。

## Recommended IDE Setup

[VSCode](https://code.visualstudio.com/) + [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) (and disable Vetur).

## Type Support for `.vue` Imports in TS

TypeScript cannot handle type information for `.vue` imports by default, so we replace the `tsc` CLI with `vue-tsc` for type checking. In editors, we need [Volar](https://marketplace.visualstudio.com/items?itemName=Vue.volar) to make the TypeScript language service aware of `.vue` types.

## Customize configuration

See [Vite Configuration Reference](https://vite.dev/config/).

## Project Setup

```sh
npm install
```

### Compile and Hot-Reload for Development

```sh
npm run dev
```

### Type-Check, Compile and Minify for Production

```sh
npm run build
```

### Run Unit Tests with [Vitest](https://vitest.dev/)

```sh
npm run test:unit
```

### Run End-to-End Tests with [Playwright](https://playwright.dev)

```sh
# Install browsers for the first run
npx playwright install

# When testing on CI, must build the project first
npm run build

# Runs the end-to-end tests
npm run test:e2e
# Runs the tests only on Chromium
npm run test:e2e -- --project=chromium
# Runs the tests of a specific file
npm run test:e2e -- tests/example.spec.ts
# Runs the tests in debug mode
npm run test:e2e -- --debug
```

### Lint with [ESLint](https://eslint.org/)

```sh
npm run lint
```
